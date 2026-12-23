import { useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { X } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { countyName } from '@/features/elections/analytics/components/harta-shared'
import { ballotDaysOf } from '@/features/elections/lib/election-days'
import { useElectionEvent } from '@/features/elections/hooks/use-elections-catalog'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { PROTOTYPE_MARKER } from '../pagini/parts'
import { useAnalyticsFormat } from '@/features/elections/analytics/lib/analytics-format'
import { BetweenRounds, Duel, Hemicycle, HundredVotes, LeadersMap, MayorSquares, Ranking, SeatBar, Swatch } from './charts'
import { bestCounty, decisiveView, hasCounties, lastOf, seatPhasesOf, useCounties, useEditions, useViews, type Counties, type View } from './data'
import { AboutData, AllContests, Band, CaseBar, ContestCards, ContestLink, EditionStrip, Failed, Figures, PAGE, Pending, PlaceSearch, PrevNext, Trail, Turnout, useAnswer, useChoice, useDate, useEventName, useFigures, ViewNotes } from './parts'

/**
 * Direction A, „Rezultatul întâi" (22 December 2026): a page that answers from the top down. The head says who came
 * first and draws it; the other editions are one strip; then the whole ranking, the counties where they exist, how
 * many voted, and the record's details closed at the end.
 */
export function ResultsFirst() {
  const { alegere } = useChoice()
  const event = useElectionEvent(alegere)
  return (
    <div className={PAGE} data-dev-marker={PROTOTYPE_MARKER}>
      <CaseBar current={alegere} />
      {event.data ? <Story key={alegere} event={event.data} /> : event.isError ? <RuledFrame className="py-10"><Failed onRetry={() => void event.refetch()} /></RuledFrame> : <RuledFrame className="py-10"><Pending /></RuledFrame>}
    </div>
  )
}

/** The head's picture: the runoff, the chamber, the mayoralties or the answer, whichever the election has. */
function Hero({ event, views }: { readonly event: ElectionEvent; readonly views: readonly View[] }) {
  const date = useDate()
  const [picked, setPicked] = useState<string | null>(null)
  const seated = views.filter((view) => view.rows.some((row) => (row.seats ?? 0) > 0))
  const view = (picked ? views.find((item) => item.key === picked) : undefined) ?? decisiveView(event, views)
  if (!view) return null
  const card = (title: string, body: ReactNode, toggle?: ReactNode) => (
    <div className="border bg-background p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {toggle}
      </div>
      {body}
    </div>
  )
  if (view.office === 'mayor') return card(t`Primăriile, după lista câștigătoare`, <MayorSquares rows={view.rows} />)
  if (event.family === 'presidential' && view.rows.length === 2) return card(t`${view.label}, ${date(view.day.ballotDate)}`, <Duel rows={view.rows} large />)
  if (event.family === 'referendum')
    return (
      <ol className="divide-y border bg-background shadow-sm">
        {views.map((item) => (
          <li key={item.key} className="p-5 sm:p-6">
            {views.length > 1 ? <p className="text-xs font-medium text-muted-foreground">{item.label}</p> : null}
            <h2 className="mb-5 mt-1 text-pretty text-base font-semibold leading-snug">{item.question}</h2>
            <Duel rows={item.rows} />
          </li>
        ))}
      </ol>
    )
  if (seated.length > 0) {
    const shown = seated.includes(view) ? view : (seated[0] ?? view)
    return card(
      t`Mandatele`,
      <Hemicycle rows={shown.rows} label={shown.label} />,
      seated.length > 1 ? <IndicatorToggle label={t`Camera sau Senatul`} value={shown.key} onChange={setPicked} options={seated.map((item) => ({ key: item.key, label: item.office === 'chamber' ? t`Camera` : t`Senatul` }))} /> : undefined,
    )
  }
  return card(t`Din 100 de voturi · ${view.label}`, <HundredVotes rows={view.rows} />)
}

function Results({ event, views }: { readonly event: ElectionEvent; readonly views: readonly View[] }) {
  const date = useDate()
  if (event.family === 'presidential') {
    const [first, second] = views
    if (!first) return null
    if (!second)
      return (
        <Band id="rezultat" title={t`Toți candidații`}>
          <Ranking rows={first.rows} top={8} columns />
        </Band>
      )
    const finalists = new Set(second.rows.map((row) => row.name))
    return (
      <Band id="rezultat" title={t`Turul 1, ${date(first.day.ballotDate)}`} lede={t`Primii doi au mers în turul 2.`}>
        <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Ranking rows={first.rows} top={6} marked={finalists} mark={t`în turul 2`} />
          </div>
          <div className="space-y-12 lg:col-span-5">
            <div>
              <h3 className="mb-4 text-sm font-semibold">{t`Din 100 de voturi în turul 1`}</h3>
              <HundredVotes rows={first.rows} />
            </div>
            <div>
              <h3 className="mb-4 text-sm font-semibold">{t`Finaliștii, de la un tur la altul`}</h3>
              <BetweenRounds first={first} second={second} />
            </div>
          </div>
        </div>
      </Band>
    )
  }
  // A referendum's questions stand in the head, each with its answer.
  if (event.family === 'referendum') return null
  const voted = views.filter((view) => view.measure === 'votes')
  if (voted.length === 0) return null
  return (
    <Band id="rezultat" title={event.family === 'local' ? t`Consiliile` : t`Voturile`} lede={event.family === 'local' ? t`Voturile pentru liste, în toată țara.` : undefined}>
      <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-2">
        {voted.map((view) => (
          <div key={view.key}>
            {voted.length > 1 ? <h3 className="mb-5 text-lg font-semibold">{view.label}</h3> : null}
            <Ranking rows={view.rows} top={7} />
            {view.result && seatPhasesOf(view.result).length ? (
              <div className="mt-8 space-y-6">
                {seatPhasesOf(view.result).map((phase) => (
                  <SeatBar key={phase.key} title={phase.title} rows={phase.rows} />
                ))}
              </div>
            ) : null}
          </div>
        ))}
        {voted.length === 1 && voted[0] ? (
          <div>
            <h3 className="mb-4 text-sm font-semibold">{t`Din 100 de voturi`}</h3>
            <HundredVotes rows={voted[0].rows} />
          </div>
        ) : null}
      </div>
    </Band>
  )
}

function MapStory({ event, views }: { readonly event: ElectionEvent; readonly views: readonly View[] }) {
  const mapped = views.filter(hasCounties)
  const [picked, setPicked] = useState<string | null>(null)
  const [county, setCounty] = useState<string | undefined>(undefined)
  const view = mapped.find((item) => item.key === picked) ?? (event.family === 'presidential' ? lastOf(mapped) : mapped[0])
  const counties = useCounties(view)
  if (!view) return null
  const here = county ? counties.byCode.get(county) : undefined
  return (
    <Band
      id="harta"
      title={t`Pe județe`}
      lede={view.office === 'mayor' ? t`Culoarea arată lista cu cele mai multe primării din județ.` : t`Culoarea arată cine a avut cele mai multe voturi. Alege un județ pentru clasamentul lui.`}
      aside={mapped.length > 1 ? <IndicatorToggle label={t`Ce arată harta`} value={view.key} onChange={setPicked} options={mapped.map((item) => ({ key: item.key, label: item.label }))} /> : undefined}
    >
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <LeadersMap counties={counties} chosen={county} onChoose={setCounty} label={t`Cine a fost primul în fiecare județ`} />
        </div>
        <aside className="lg:col-span-4" aria-live="polite">
          <CountyPanel view={view} code={county} rows={here?.rows ?? view.rows} onClear={() => setCounty(undefined)} />
          {county ? null : <BestCounties view={view} counties={counties} onChoose={setCounty} />}
        </aside>
      </div>
    </Band>
  )
}

/** The ranking beside a map: the country's, or the chosen county's. */
export function CountyPanel({ view, code, rows, onClear, top = 6 }: { readonly view: View; readonly code: string | undefined; readonly rows: View['rows']; readonly onClear: () => void; readonly top?: number }) {
  const has = (office: string) => view.day.offices.some((item) => item.office === office && item.contests > 0)
  const at = (office: string, place: string, text: string) => ({ key: `${view.day.occurrenceKey}:${office}:${place}`, text })
  const parliament = view.office === 'chamber' || view.office === 'senate'
  const local = view.office === 'mayor' || view.office === 'county_council' || view.office === 'local_council'
  // Every contest keeps a way in: the county's own, the Capital's two, the votes from abroad.
  const contests = [
    ...(code && parliament && view.ballot ? [at(view.office, `county:${code}`, t`Rezultatul complet din județ`)] : []),
    ...(!code && parliament && view.ballot ? [at(view.office, 'diaspora', t`Votul din străinătate`)] : []),
    ...(code && local && code !== 'B' && has('county_council') ? [at('county_council', `county:${code}`, t`Consiliul județean`)] : []),
    ...(code && local && code !== 'B' && has('county_council_president') ? [at('county_council_president', `county:${code}`, t`Președintele consiliului județean`)] : []),
    ...(code === 'B' && local && has('general_mayor') ? [at('general_mayor', 'uat:179132', t`Primarul general`)] : []),
    ...(code === 'B' && local && has('general_council') ? [at('general_council', 'uat:179132', t`Consiliul General`)] : []),
  ]
  return (
    <div className="border bg-background p-5">
      <div className="mb-5 flex min-h-8 items-center justify-between gap-3">
        <h3 className="text-lg font-semibold tracking-tight">{code ? countyName(code) : (view.place ?? t`România`)}</h3>
        {code ? (
          <button type="button" onClick={onClear} className="inline-flex min-h-8 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <X className="size-3.5" aria-hidden="true" />
            {t`Toată țara`}
          </button>
        ) : (
          <span className="text-sm text-muted-foreground">{view.label}</span>
        )}
      </div>
      <Ranking key={code ?? 'ro'} rows={rows} top={top} size="compact" />
      {contests.length ? (
        <ul className="mt-5 space-y-1.5 border-t pt-4 text-sm">
          {contests.map((item) => (
            <li key={item.key}>
              <ContestLink contestKey={item.key} className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 sm:min-h-0">
                {item.text}
              </ContestLink>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** Where each of the first did best: a way into the map, and the reading a two-name ranking leaves room for. */
export function BestCounties({ view, counties, onChoose, top = 4 }: { readonly view: View; readonly counties: Counties; readonly onChoose: (code: string) => void; readonly top?: number }) {
  const format = useAnalyticsFormat()
  if (view.office.startsWith('referendum')) return null
  const rows = view.rows.slice(0, top).flatMap((row) => {
    const best = bestCounty(counties, row)
    return best ? [{ row, best }] : []
  })
  if (rows.length === 0) return null
  return (
    <div className="mt-6 px-5">
      <h3 className="text-sm font-semibold">{view.office === 'mayor' ? t`Județul cu cele mai multe primării` : t`Cel mai bun județ`}</h3>
      <ul className="mt-2 divide-y text-sm">
        {rows.map(({ row, best }) => (
          <li key={row.key}>
            <button type="button" onClick={() => onChoose(best.code)} className="flex min-h-11 w-full items-center gap-2 text-left hover:bg-muted/40 sm:min-h-9">
              <Swatch row={row} />
              <span className="min-w-0 truncate text-muted-foreground">{row.party ? lastOf(row.name.split(' ')) : row.name}</span>
              <span className="ml-auto shrink-0 font-medium text-foreground">{countyName(best.code)}</span>
              <span className="w-14 shrink-0 text-right tabular-nums text-muted-foreground">{best.row.share !== null ? format.pct(best.row.share) : format.n(best.row.seats ?? 0)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Story({ event }: { readonly event: ElectionEvent }) {
  const date = useDate()
  const state = useViews(event)
  const { views } = state
  const editions = useEditions(event)
  const name = useEventName(event)
  const answer = useAnswer(event, views, true)
  const figures = useFigures(event, views)
  const view = decisiveView(event, views)
  const mapped = views.some(hasCounties)
  const empty = !state.pending && !state.failed && views.length === 0
  return (
    <>
      <header className="border-b">
        <RuledFrame className="py-7 sm:py-10">
          <Trail event={event} />
          <div className="mt-5 grid grid-cols-1 items-start gap-x-12 gap-y-7 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
            <div className="min-w-0">
              <h1 className="max-w-[16ch] text-balance text-[clamp(2rem,6vw+0.5rem,2.5rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-foreground sm:text-5xl">{name}</h1>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground">
                {event.occurrences.length <= 3 ? <span>{[view?.place, ...ballotDaysOf(event).map((day) => date(day.ballotDate))].filter(Boolean).join(' · ')}</span> : null}
                {view ? <ViewNotes view={view} /> : null}
              </p>
              {answer ? <p className="mt-5 max-w-[36ch] text-pretty text-lg leading-snug text-foreground sm:text-xl">{answer}</p> : state.pending ? <Pending className="mt-5 h-14 max-w-md" /> : null}
            </div>
            {/* On a phone the picture comes before the figures. */}
            <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">{state.failed ? <Failed onRetry={state.retry} /> : view ? <Hero event={event} views={views} /> : state.pending ? <Pending /> : null}</div>
            <Figures figures={figures} />
          </div>
        </RuledFrame>
      </header>
      <EditionStrip event={event} editions={editions} current={event.eventKey} />
      {event.family === 'local' ? (
        <Band id="localitate" title={t`Cum s-a votat la tine`} lede={t`Caută o localitate pentru primar, consilii și toate celelalte alegeri de acolo.`}>
          <div className="max-w-xl">
            <PlaceSearch />
          </div>
        </Band>
      ) : null}
      {empty ? (
        <Band id="scrutine" title={t`Scrutinele`}>
          <ContestCards event={event} />
        </Band>
      ) : null}
      {event.family === 'local' && mapped ? <MapStory event={event} views={views} /> : null}
      <Results event={event} views={views} />
      {event.family !== 'local' && mapped ? <MapStory event={event} views={views} /> : null}
      {view && (view.voted !== null || view.valid !== null) ? (
        <Band id="prezenta" title={t`Prezența`} lede={!mapped && event.family !== 'local' && !view.place ? t`Pentru această alegere, sursa publică numai totalul național, fără județe.` : undefined}>
          <Turnout event={event} view={view} />
        </Band>
      ) : null}
      <AllContests event={event} />
      <AboutData event={event} />
      <PrevNext editions={editions} current={event.eventKey} />
    </>
  )
}
