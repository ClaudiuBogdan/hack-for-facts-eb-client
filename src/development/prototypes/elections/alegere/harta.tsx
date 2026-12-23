import { t } from '@lingui/core/macro'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { useAnalyticsFormat } from '@/features/elections/analytics/lib/analytics-format'
import { useElectionEvent } from '@/features/elections/hooks/use-elections-catalog'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { PROTOTYPE_MARKER } from '../pagini/parts'
import { BetweenRounds, Duel, Hemicycle, HundredVotes, LeadersMap } from './charts'
import { decisiveView, hasCounties, useCounties, useEditions, useViews, type Edition, type View } from './data'
import { AboutData, AllContests, Band, CaseBar, ContestCards, EditionRows, ElectionLink, Failed, PAGE, Pending, PlaceSearch, Trail, useAnswer, useChoice, useDate, useEventName, ViewNotes } from './parts'
import { BestCounties, CountyPanel } from './rezultat'

/**
 * Direction B, „Harta și clasamentul" (22 December 2026): one board. A switch picks the round or the chamber, the map
 * fills the left, the ranking the right, and a county changes the ranking. Where the source has no counties the
 * board keeps its shape with the hundred votes in the map's place. Under it, every edition as one row.
 */
export function MapBeside() {
  const { alegere } = useChoice()
  const event = useElectionEvent(alegere)
  return (
    <div className={PAGE} data-dev-marker={PROTOTYPE_MARKER}>
      <CaseBar current={alegere} />
      {event.data ? <Board key={alegere} event={event.data} /> : event.isError ? <RuledFrame className="py-10"><Failed onRetry={() => void event.refetch()} /></RuledFrame> : <RuledFrame className="py-10"><Pending /></RuledFrame>}
    </div>
  )
}

function Stepper({ editions, current }: { readonly editions: readonly Edition[]; readonly current: string }) {
  const at = editions.findIndex((edition) => edition.eventKey === current)
  const step = (edition: Edition | undefined, next: boolean) =>
    edition ? (
      <ElectionLink eventKey={edition.eventKey} className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium tabular-nums text-foreground hover:bg-muted/60 sm:min-h-9">
        {next ? null : <ChevronLeft className="size-4" aria-hidden="true" />}
        {edition.year}
        {next ? <ChevronRight className="size-4" aria-hidden="true" /> : null}
      </ElectionLink>
    ) : null
  if (at < 0) return null
  return (
    <nav aria-label={t`Ediția anterioară și următoare`} className="flex items-center border">
      {step(editions[at - 1], false)}
      {step(editions[at + 1], true)}
    </nav>
  )
}

/** The board's left side where the source has no counties: the same question, answered with a hundred votes. */
function WithoutMap({ view, first }: { readonly view: View; readonly first?: View }) {
  const seats = view.rows.some((row) => (row.seats ?? 0) > 0)
  return (
    <div className="flex h-full flex-col justify-center gap-10">
      {view.rows.length === 2 ? <Duel rows={view.rows} large /> : null}
      {first ? (
        <div>
          <h3 className="mb-4 text-sm font-semibold">{t`Finaliștii, de la un tur la altul`}</h3>
          <BetweenRounds first={first} second={view} />
        </div>
      ) : null}
      {view.measure === 'votes' && view.rows.length > 2 ? (
        <div>
          <h3 className="mb-4 text-sm font-semibold">{t`Din 100 de voturi`}</h3>
          <HundredVotes rows={view.rows} named={6} />
        </div>
      ) : null}
      {seats ? <Hemicycle rows={view.rows} label={view.label} /> : null}
      {view.place ? null : <p className="text-sm text-muted-foreground">{t`Pentru această alegere, sursa publică numai totalul național, fără județe.`}</p>}
    </div>
  )
}

function Board({ event }: { readonly event: ElectionEvent }) {
  const format = useAnalyticsFormat()
  const date = useDate()
  const { vedere, judet, set } = useChoice()
  const state = useViews(event)
  const editions = useEditions(event)
  const name = useEventName(event)
  const answer = useAnswer(event, state.views)
  const view = state.views.find((item) => item.key === vedere) ?? decisiveView(event, state.views)
  const counties = useCounties(view)
  const mapped = hasCounties(view)
  const here = judet && mapped ? counties.byCode.get(judet) : undefined
  // A runoff without counties: the first round stands beside it, not the same two names again.
  const opening = !mapped && view && view.rows.length === 2 && event.family === 'presidential' ? state.views.find((item) => item !== view) : undefined
  const empty = !state.pending && !state.failed && state.views.length === 0
  const facts = view
    ? [
        [t`Au votat`, view.voted],
        [t`Voturi valabile`, view.valid],
        [t`Voturi nule`, view.invalid],
        [t`Înscriși pe liste`, view.registered],
      ].filter((fact): fact is [string, number] => fact[1] !== null)
    : []
  return (
    <>
      <header>
        <RuledFrame className="pb-6 pt-7 sm:pt-9">
          <Trail event={event} />
          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div className="min-w-0">
              <h1 className="text-3xl font-extrabold leading-[1.05] tracking-tighter text-foreground sm:text-4xl">{name}</h1>
              {answer ? <p className="mt-2 max-w-[70ch] text-pretty text-base text-muted-foreground sm:text-lg">{answer}</p> : null}
            </div>
            <Stepper editions={editions} current={event.eventKey} />
          </div>
        </RuledFrame>
      </header>
      {empty ? (
        <Band id="scrutine" title={t`Scrutinele`}>
          <ContestCards event={event} />
        </Band>
      ) : (
        <section aria-label={t`Rezultatul`} className="border-y">
          <RuledFrame className="py-6">
            {state.failed ? <Failed onRetry={state.retry} /> : null}
            {view ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  {state.views.length > 1 ? (
                    <IndicatorToggle label={t`Ce arată pagina`} value={view.key} onChange={(key) => set({ vedere: key, judet })} options={state.views.map((item) => ({ key: item.key, label: item.label }))} />
                  ) : (
                    <p className="text-sm font-semibold">{view.label}</p>
                  )}
                  <p className="flex items-center gap-4 text-sm text-muted-foreground">
                    <ViewNotes view={view} />
                    <span>{[view.place, date(view.day.ballotDate)].filter(Boolean).join(' · ')}</span>
                  </p>
                </div>
                {view.question ? <p className="mt-5 max-w-[70ch] text-pretty text-lg font-medium leading-snug">{view.question}</p> : null}
                <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
                  <div className="min-w-0 lg:col-span-8">{mapped ? <LeadersMap counties={counties} chosen={judet} onChoose={(code) => set({ judet: code })} label={t`Cine a fost primul în fiecare județ`} /> : <WithoutMap view={view} {...(opening ? { first: opening } : {})} />}</div>
                  <aside className="min-w-0 lg:col-span-4" aria-live="polite">
                    <CountyPanel view={opening ?? view} code={here ? judet : undefined} rows={here?.rows ?? (opening ?? view).rows} onClear={() => set({ judet: undefined })} top={7} />
                    {!here && mapped ? <BestCounties view={view} counties={counties} onChoose={(code) => set({ judet: code })} /> : null}
                    {!here && facts.length ? (
                      <dl className="mt-6 space-y-1.5 px-5 text-sm">
                        {opening ? <div className="pb-1 font-semibold">{view.label}</div> : null}
                        {facts.map(([label, value]) => (
                          <div key={label} className="flex justify-between gap-4">
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="tabular-nums text-foreground">{format.n(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </aside>
                </div>
              </>
            ) : state.pending ? (
              <Pending className="h-[28rem]" />
            ) : null}
          </RuledFrame>
        </section>
      )}
      {event.family === 'local' ? (
        <Band id="localitate" title={t`Cum s-a votat la tine`}>
          <div className="max-w-xl">
            <PlaceSearch />
          </div>
        </Band>
      ) : null}
      {editions.length > 1 ? (
        <Band id="editii" title={t`Toate edițiile`} lede={event.family === 'presidential' ? t`Ultimul tur din fiecare an.` : undefined}>
          <EditionRows event={event} editions={editions} current={event.eventKey} />
        </Band>
      ) : null}
      <AllContests event={event} />
      <AboutData event={event} />
    </>
  )
}
