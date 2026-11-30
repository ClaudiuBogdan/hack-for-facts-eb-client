import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ArrowLeft, Building2, Flag, Landmark, Star, Users, Vote } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HomeBand, HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { useAnalyticsFormat } from '@/features/elections/analytics/lib/analytics-format'
import { lineLabel, type Line } from '@/features/elections/analytics/lib/lines'
import { ShareBars, type ShareRow } from '@/features/elections/front-door/components/front-door-parts'
import { cn } from '@/lib/utils'
import { PLACE_SAMPLES, usePlaceElections, type PlaceElections, type PlaceResult, type PlaceSample } from './localitate-data'
import { PROTOTYPE_MARKER } from './parts'

/**
 * `/alegeri/loc/<SIRUTA>`, the place page, as a prototype (owner, 30 November 2026): one locality's elections, local
 * first; candidates named as on a contest page, independents included; each figure compared with the county where
 * the data serves it. The head follows companies' profile head and the entity-header rule (the whole name, never
 * clamped); the icon bar is the hubs'. Read live, in the browser, one request per locality.
 */

const MISSING = 'nu avem date'

function sections(sector: boolean): readonly HomeSection[] {
  return [
    { id: 'primaria', label: sector ? t`Primăriile` : t`Primăria`, icon: Building2 },
    { id: 'consilii', label: t`Consiliile`, icon: Users },
    { id: 'parlament', label: t`Parlament`, icon: Landmark },
    { id: 'presedinte', label: t`Președinte`, icon: Flag },
    { id: 'europarlamentare', label: t`Europarlamentare`, icon: Star },
    { id: 'prezenta', label: t`Prezența`, icon: Vote },
  ]
}

/** The headline's size by the name's length: a long name keeps its whole self, a step smaller (entity-header rule). */
const nameSize = (name: string) => (name.length > 22 ? 'text-[2.25rem] sm:text-5xl' : 'text-[2.75rem] sm:text-6xl lg:text-7xl')

/** A candidate's name: an independent as on the ballot; a party's candidate, which the API serves as the party, by its short name. */
const candidateName = (candidate: PlaceResult['candidates'][number]) =>
  candidate.kind === 'independent' || candidate.line === 'other' || candidate.line === 'ind' ? candidate.label : lineLabel(candidate.line)

/** A ballot's candidates as rows, the first few. */
function candidateRows(result: PlaceResult, top = 4): readonly ShareRow[] {
  return result.candidates.slice(0, top).map((candidate, index) => ({ key: `${index}`, name: candidateName(candidate), line: candidate.line, share: candidate.share }))
}

/** A party election's rows: a party's lists joined on its line, a list the lines do not know under its own name. */
function lineRows(result: PlaceResult, before?: PlaceResult | null, top = 6): readonly ShareRow[] {
  const groups = new Map<string, { name: string; line: Line; votes: number }>()
  for (const candidate of result.candidates) {
    const key = candidate.line === 'other' || candidate.line === 'ind' ? `label:${candidate.label}` : candidate.line
    const name = candidate.line === 'other' || candidate.line === 'ind' ? candidate.label : lineLabel(candidate.line)
    const was = groups.get(key)
    groups.set(key, { name, line: candidate.line, votes: (was?.votes ?? 0) + candidate.votes })
  }
  const beforeShare = (line: Line) => {
    if (!before || line === 'other' || line === 'ind' || before.whole <= 0) return undefined
    const votes = before.candidates.filter((candidate) => candidate.line === line).reduce((sum, candidate) => sum + candidate.votes, 0)
    return votes > 0 ? votes / before.whole : undefined
  }
  return [...groups]
    .sort((a, b) => b[1].votes - a[1].votes)
    .slice(0, top)
    .map(([key, group]) => ({ key, name: group.name, line: group.line, share: result.whole > 0 ? group.votes / result.whole : 0, before: beforeShare(group.line) }))
}

function Missing({ children }: { readonly children?: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children ?? MISSING}</p>
}

/** One election's block: its title, the turnout as the source gives it, its rows. */
function Ballot({ title, result, rows, note, wide = false, before }: { readonly title: string; readonly result: PlaceResult | null | undefined; readonly rows: (result: PlaceResult) => readonly ShareRow[]; readonly note?: ReactNode; readonly wide?: boolean; readonly before?: string }) {
  const format = useAnalyticsFormat()
  const figure = result ? (result.rate !== null ? t`prezență ${format.pct(result.rate)}` : result.voted !== null ? t`au votat ${format.n(result.voted)}` : null) : null
  return (
    <section aria-label={title} className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-4 text-sm">
        <h3 className="font-medium text-foreground">{title}</h3>
        {figure ? <span className="shrink-0 text-muted-foreground">{figure}</span> : null}
      </div>
      {result ? <ShareBars rows={rows(result)} pct={(share) => format.pct(share)} wide={wide} {...(before ? { beforeYear: before } : {})} /> : <Missing />}
      {result?.tied ? <p className="mt-2 text-xs text-muted-foreground">{t`Egalitate între primii doi.`}</p> : null}
      {note ? <p className="mt-2 text-xs text-muted-foreground">{note}</p> : null}
    </section>
  )
}

/** The leader's share here against the county's, where both are served. */
function CountyNote({ here, county, countyName }: { readonly here: PlaceResult | null | undefined; readonly county: PlaceResult | null | undefined; readonly countyName: string }) {
  const format = useAnalyticsFormat()
  const first = here ? lineRows(here, null, 1)[0] : undefined
  if (!first || !county || county.whole <= 0) return null
  const there = county.candidates.filter((candidate) => (first.line === 'other' || first.line === 'ind' ? candidate.label === first.name : candidate.line === first.line)).reduce((sum, candidate) => sum + candidate.votes, 0) / county.whole
  return <>{t`${first.name}: ${format.pct(first.share)} aici, ${format.pct(there)} în ${countyName}.`}</>
}

function Head({ place, data }: { readonly place: PlaceSample; readonly data: PlaceElections | undefined }) {
  const format = useAnalyticsFormat()
  const registered = data?.['mayor2024']?.registered ?? data?.['council2024']?.registered ?? null
  return (
    <section className="relative border-b" aria-labelledby="loc-titlu">
      <TwoLayerLattice idPrefix="alegeri-loc" />
      <RuledFrame className="py-10 sm:py-12 lg:py-12">
        <CornerTicks />
        <div className="min-w-0 max-w-4xl">
          <nav aria-label={t`Ești aici`} className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <a href="/alegeri" className="group -my-3 inline-flex items-center gap-1.5 py-3 hover:text-foreground">
              <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
              {t`Alegeri`}
            </a>
            <span aria-hidden="true" className="text-muted-foreground/50">
              /
            </span>
            <span>{place.sector ? t`Municipiul București` : t`Județul ${place.countyName}`}</span>
          </nav>
          <h1 id="loc-titlu" className={cn('mt-4 font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em]', nameSize(place.name))}>
            {place.name}
          </h1>
          <p className="mt-4 max-w-[64ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t`Cum a votat, la fiecare alegere din date: primăria, consiliile, Parlamentul, președintele și Parlamentul European.`}
          </p>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span>{place.kind}</span>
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

function Figures({ data }: { readonly data: PlaceElections }) {
  const format = useAnalyticsFormat()
  const link = (hash: string) => (label: ReactNode, className: string) => (
    <a href={`#${hash}`} className={className}>
      {label}
    </a>
  )
  const mayor = data['mayor2024']
  const runoff = data['p2025b']
  const facts: HubFact[] = [
    ...(mayor?.candidates[0] ? [{ key: 'primar', value: 100 * mayor.candidates[0].share, digits: 1, unit: '%', label: t`${candidateName(mayor.candidates[0])}, cele mai multe voturi la primărie`, note: t`locale 2024`, link: link('primaria') }] : []),
    ...(mayor?.voted != null ? [{ key: 'votanti', value: mayor.voted, digits: 0, label: t`Au votat la locale`, note: mayor.registered != null ? t`din ${format.n(mayor.registered)} înscriși, 2024` : t`2024`, link: link('prezenta') }] : []),
    ...(runoff?.rate != null ? [{ key: 'prezidentiale', value: 100 * runoff.rate, digits: 2, unit: '%', label: t`Prezență, turul 2 al prezidențialelor`, note: t`18 mai 2025, cum o dă sursa`, link: link('presedinte') }] : []),
  ]
  return <HubFiguresBand facts={facts} locale={format.locale} plain arrow="down" />
}

function PlacePage({ place }: { readonly place: PlaceSample }) {
  const read = usePlaceElections(place)
  const data = read.data
  const ballot = (key: string) => data?.[key]
  return (
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <Head place={place} data={data} />
      <HomeSectionNav title={place.name} sections={sections(place.sector)} />
      <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
        <RuledFrame>{data ? <Figures data={data} /> : <div className="h-36 animate-pulse bg-muted/30" aria-hidden="true" />}</RuledFrame>
      </section>
      {read.isError ? <RuledFrame className="py-10 text-sm text-muted-foreground">{t`Nu am putut citi alegerile localității.`}</RuledFrame> : null}
      {data ? (
        <>
          <HomeBand id="primaria" labelledBy="loc-primaria">
            <HubSectionHead
              titleId="loc-primaria"
              title={place.sector ? t`Primăriile, 2012–2024` : t`Primăria, 2012–2024`}
              lede={
                <>
                  {t`Candidații la primărie la fiecare alegere locală, cu ponderea voturilor valabile. Numele, ca pe buletinul de vot.`}{' '}
                  <HubInfoNote>{t`Primul are cele mai multe voturi; un mandat se acordă după regulile turului și ale validării, pe pagina cursei.`}</HubInfoNote>
                </>
              }
            />
            <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
              {place.sector ? <Ballot title={t`Primarul general, 2024 (voturile din sector)`} result={ballot('generalMayor2024')} rows={(r) => candidateRows(r, 5)} wide /> : null}
              {(['2024', '2020', '2016', '2012'] as const).map((year) => (
                <Ballot key={year} title={place.sector ? t`Primarul sectorului, ${year}` : t`Primar, ${year}`} result={ballot(`mayor${year}`)} rows={(r) => candidateRows(r)} wide />
              ))}
            </div>
          </HomeBand>

          <HomeBand id="consilii" labelledBy="loc-consilii">
            <HubSectionHead titleId="loc-consilii" title={t`Consiliile, 2024`} lede={t`Voturile pentru liste la consiliul local și la cel județean, în localitate.`} />
            <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
              <Ballot title={place.sector ? t`Consiliul local al sectorului` : t`Consiliul local`} result={ballot('council2024')} rows={(r) => lineRows(r)} />
              {place.sector ? (
                <Ballot title={t`Consiliul General (voturile din sector)`} result={ballot('generalCouncil2024')} rows={(r) => lineRows(r)} />
              ) : (
                <Ballot title={t`Consiliul județean (voturile din localitate)`} result={ballot('countyCouncil2024')} rows={(r) => lineRows(r)} />
              )}
            </div>
          </HomeBand>

          <HomeBand id="parlament" labelledBy="loc-parlament">
            <HubSectionHead titleId="loc-parlament" title={t`Parlamentul, 2020–2024`} lede={t`Voturile din localitate la Cameră și la Senat. Semnul scurt arată ponderea din 2020.`} />
            <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
              <Ballot
                title={t`Camera Deputaților, 2024`}
                result={ballot('chamber2024')}
                rows={(r) => lineRows(r, ballot('chamber2020'))}
                before="2020"
                note={<CountyNote here={ballot('chamber2024')} county={ballot('chamber2024County')} countyName={place.sector ? t`București` : t`județul ${place.countyName}`} />}
              />
              <Ballot title={t`Senatul, 2024`} result={ballot('senate2024')} rows={(r) => lineRows(r, ballot('senate2020'))} before="2020" />
            </div>
          </HomeBand>

          <HomeBand id="presedinte" labelledBy="loc-presedinte">
            <HubSectionHead titleId="loc-presedinte" title={t`Președintele, 2019–2025`} lede={t`Fiecare tur, cu voturile din localitate. Primul tur din 24 noiembrie 2024 a fost anulat.`} />
            <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
              <Ballot
                title={t`2025, turul 2 · 18 mai`}
                result={ballot('p2025b')}
                rows={(r) => candidateRows(r, 2)}
                wide
                note={<CountyNote here={ballot('p2025b')} county={ballot('p2025bCounty')} countyName={place.sector ? t`București` : t`județul ${place.countyName}`} />}
              />
              <Ballot title={t`2025, turul 1 · 4 mai`} result={ballot('p2025a')} rows={(r) => candidateRows(r, 5)} wide />
              <Ballot title={t`2024, turul 1 · 24 noiembrie (anulat)`} result={ballot('p2024')} rows={(r) => candidateRows(r, 5)} wide />
              <Ballot title={t`2019, turul 2 · 24 noiembrie`} result={ballot('p2019b')} rows={(r) => candidateRows(r, 2)} wide />
            </div>
          </HomeBand>

          <HomeBand id="europarlamentare" labelledBy="loc-europarlamentare">
            <HubSectionHead titleId="loc-europarlamentare" title={t`Parlamentul European, 2019–2024`} lede={t`Voturile din localitate pentru fiecare listă.`} />
            <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
              <Ballot
                title={t`2024`}
                result={ballot('eu2024')}
                rows={(r) => lineRows(r, ballot('eu2019'))}
                before="2019"
                note={<CountyNote here={ballot('eu2024')} county={ballot('eu2024County')} countyName={place.sector ? t`București` : t`județul ${place.countyName}`} />}
              />
              <Ballot title={t`2019`} result={ballot('eu2019')} rows={(r) => lineRows(r)} />
            </div>
          </HomeBand>

          <TurnoutTable data={data} />
        </>
      ) : read.isPending ? (
        <RuledFrame className="py-14">
          <div className="h-96 animate-pulse bg-muted/30" aria-hidden="true" />
        </RuledFrame>
      ) : null}
    </div>
  )
}

const TURNOUT_ROWS: readonly (readonly [string, () => string])[] = [
  ['p2025b', () => t`Prezidențiale 2025, turul 2`],
  ['p2025a', () => t`Prezidențiale 2025, turul 1`],
  ['chamber2024', () => t`Parlamentare 2024`],
  ['p2024', () => t`Prezidențiale 2024, turul 1 (anulat)`],
  ['mayor2024', () => t`Locale 2024`],
  ['eu2024', () => t`Europarlamentare 2024`],
  ['chamber2020', () => t`Parlamentare 2020`],
  ['mayor2020', () => t`Locale 2020`],
  ['p2019b', () => t`Prezidențiale 2019, turul 2`],
  ['eu2019', () => t`Europarlamentare 2019`],
  ['mayor2016', () => t`Locale 2016`],
  ['mayor2012', () => t`Locale 2012`],
]

/** How many voted here at each election: the counts as the source gives them, the rate only where it serves one. */
function TurnoutTable({ data }: { readonly data: PlaceElections }) {
  const format = useAnalyticsFormat()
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
      <div className="mt-10 max-w-3xl overflow-x-auto border-y">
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
            {TURNOUT_ROWS.map(([key, name]) => {
              const row = data[key]
              return (
                <tr key={key}>
                  <th scope="row" className="py-2 pr-3 text-left font-normal text-foreground">{name()}</th>
                  <td className="py-2 pl-3 text-right tabular-nums">{row?.voted != null ? format.n(row.voted) : <span className="text-muted-foreground">{MISSING}</span>}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{row?.registered != null ? format.n(row.registered) : <span className="text-muted-foreground">{MISSING}</span>}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{row?.rate != null ? format.pct(row.rate) : <span className="text-muted-foreground">{t`nu e dată`}</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </HomeBand>
  )
}

/** The prototype: a switch between the three sample places the owner chose, over the page. */
export function ElectionsPlacePrototype() {
  const [siruta, setSiruta] = useState(PLACE_SAMPLES[0]?.siruta ?? '')
  const place = PLACE_SAMPLES.find((sample) => sample.siruta === siruta) ?? PLACE_SAMPLES[0]
  if (!place) return null
  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <div className="flex flex-wrap gap-2 border-b bg-amber-50 px-5 py-2 text-sm dark:bg-amber-950/30">
        <span className="text-muted-foreground">Prototip · localitatea:</span>
        {PLACE_SAMPLES.map((sample) => (
          <button key={sample.siruta} type="button" onClick={() => setSiruta(sample.siruta)} className={cn('rounded-sm border px-2 py-0.5', sample.siruta === siruta ? 'bg-foreground text-background' : 'bg-background')}>
            {sample.name}
          </button>
        ))}
        <Link to="/alegeri" className="ml-auto text-muted-foreground underline-offset-4 hover:underline">
          /alegeri
        </Link>
      </div>
      <PlacePage key={place.siruta} place={place} />
    </div>
  )
}
