import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { useContestNotes } from '../../catalog/contest-figures'
import { formatIsoDate } from '../../catalog/elections-catalog-text'
import { RESULTS_ID } from '../../lib/election-days'
import type { ViewEntry } from '../hooks/use-election-views'
import { seatPhasesOf } from '../lib/contenders'
import { isMayoralties, type View } from '../lib/election-views'
import { sourceLabel } from '../lib/election-words'
import { BetweenRounds } from './election-marks'
import { ResultBand, ResultLoading } from './result-frame'
import { HundredVotes, Ranking, SeatPhases } from './result-marks'
import { ResultNotes } from './result-notes'

/** What to know before trusting a result's figures, behind the page's one kind of marker. */
export function ViewNotes({ view }: { readonly view: View }) {
  const { i18n } = useLingui()
  const { source } = view
  const isTotal = source.kind === 'result' && source.target.contestKey === null
  const notes = useContestNotes(i18n, source.kind === 'result' ? { status: source.day.status, office: source.office } : null, view.result, isTotal ? 'office' : 'contest')
  const own = source.kind === 'mayoralties' ? [t`Primăriile sunt numărate din voturi sau din mandatele declarate, cu tot cu turul doi și alegerile repetate; totalul publicat de sursă poate diferi cu câteva.`] : []
  return <CaveatsMarker notes={[...own, ...notes]} />
}

/** The first round ranked, its finalists marked, and what each gained by the second. */
function Rounds({ entries, onRetry }: { readonly entries: readonly ViewEntry[]; readonly onRetry: () => void }) {
  const { i18n } = useLingui()
  const [first, second] = entries
  if (!first) return null
  const date = formatIsoDate(i18n.locale, first.source.day.ballotDate)
  const title = second ? t`Turul 1, ${date}` : t`Toți candidații`
  const finalists = second?.state === 'served' ? second.view.rows : null
  return (
    <ResultBand id={RESULTS_ID} title={title} lede={second ? <Trans>Primii doi au mers în turul 2.</Trans> : undefined} aside={first.state === 'served' && second ? <ViewNotes view={first.view} /> : undefined}>
      {first.state === 'served' ? (
        second ? (
          <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-7">
              <Ranking rows={first.view.rows} top={6} {...(finalists ? { marked: { names: new Set(finalists.map((row) => row.name)), text: t`în turul 2` } } : {})} />
            </div>
            <div className="min-w-0 space-y-12 lg:col-span-5">
              {first.view.rows.every((row) => row.share !== null) ? (
                <div>
                  <h3 className="mb-4 text-sm font-semibold">
                    <Trans>Din 100 de voturi valabile, în turul 1</Trans>
                  </h3>
                  <HundredVotes rows={first.view.rows} />
                </div>
              ) : null}
              {finalists ? (
                <div className="has-[>h3:only-child]:hidden">
                  <h3 className="mb-4 text-sm font-semibold">
                    <Trans>Finaliștii, de la un tur la altul</Trans>
                  </h3>
                  <BetweenRounds first={first.view.rows} second={finalists} />
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <Ranking rows={first.view.rows} top={8} columns />
        )
      ) : (
        <EntryState entry={first} onRetry={onRetry} />
      )}
    </ResultBand>
  )
}

/** A result that is not here: still coming, failed, or not in the data. */
export function EntryState({ entry, onRetry }: { readonly entry: ViewEntry; readonly onRetry: () => void }) {
  if (entry.state === 'pending') return <ResultLoading className="h-64" />
  if (entry.state === 'error') {
    return (
      <ElectionsLoadError onRetry={onRetry}>
        <Trans>Rezultatele nu s-au încărcat.</Trans>
      </ElectionsLoadError>
    )
  }
  return (
    <p role="status" className="border-y border-border/70 py-6 text-sm text-muted-foreground">
      <Trans>Totalurile pentru această selecție nu sunt disponibile în date.</Trans>
    </p>
  )
}

/** One office's lists for the whole country: the ranking, and its seats where two allocations are served apart. */
function OfficeColumn({ entry, titled, noted, onRetry }: { readonly entry: ViewEntry; readonly titled: boolean; readonly noted: boolean; readonly onRetry: () => void }) {
  const { i18n } = useLingui()
  const phases = entry.state === 'served' && entry.view.result && entry.source.office === 'county_council' ? seatPhasesOf(entry.view.result) : []
  return (
    <div className="min-w-0">
      {titled ? (
        <h3 className="mb-5 flex items-center gap-3 text-lg font-semibold">
          {sourceLabel(i18n, entry.source)}
          {entry.state === 'served' ? <ViewNotes view={entry.view} /> : null}
        </h3>
      ) : null}
      {entry.state === 'served' ? (
        <>
          {entry.view.measure === 'seats' && noted ? (
            <p className="mb-5 text-sm text-muted-foreground">
              <Trans>Voturile nu sunt în date; ordinea este după mandate.</Trans>
            </p>
          ) : null}
          {entry.view.result && noted ? <ResultNotes result={entry.view.result} /> : null}
          <Ranking rows={entry.view.rows} top={7} townHalls={isMayoralties(entry.source)} />
          {phases.length > 0 && entry.view.measure === 'votes' ? (
            <div className="mt-8 space-y-6">
              <SeatPhases phases={phases} top={6} />
            </div>
          ) : null}
        </>
      ) : (
        <EntryState entry={entry} onRetry={onRetry} />
      )}
    </div>
  )
}

/** Every result the head did not already give in full. A referendum's questions stand in the head, each with its answer. */
export function ElectionResults({ event, entries, onRetry }: { readonly event: ElectionEvent; readonly entries: readonly ViewEntry[]; readonly onRetry: () => void }) {
  if (event.family === 'referendum') return null
  if (event.family === 'presidential') return <Rounds entries={entries} onRetry={onRetry} />
  const offices = entries.filter((entry) => entry.source.kind === 'result')
  const [only] = offices
  if (!only) return null
  const isLocal = event.family === 'local'
  const measures = new Set(offices.flatMap((entry) => (entry.state === 'served' ? [entry.view.measure] : [])))
  // Seats alone, in every column: said once for all of them.
  const onlySeats = measures.size === 1 && measures.has('seats')
  const [first] = offices.flatMap((entry) => (entry.state === 'served' && entry.view.result ? [entry.view.result] : []))
  return (
    <ResultBand
      id={RESULTS_ID}
      title={onlySeats ? <Trans>Mandatele, pe liste</Trans> : isLocal ? measures.size > 1 ? <Trans>Rezultatele, pe funcții</Trans> : <Trans>Voturile, pe funcții</Trans> : <Trans>Voturile</Trans>}
      lede={onlySeats ? <Trans>Voturile nu sunt în date; ordinea este după mandate.</Trans> : isLocal ? <Trans>Listele, în toată țara.</Trans> : undefined}
    >
      {onlySeats && first ? <ResultNotes result={first} /> : null}
      <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-2">
        {offices.map((entry) => (
          <OfficeColumn key={entry.source.key} entry={entry} titled={offices.length > 1 || isLocal} noted={!onlySeats} onRetry={onRetry} />
        ))}
        {offices.length === 1 && only.state === 'served' && only.view.measure === 'votes' && only.view.rows.every((row) => row.share !== null) ? (
          <div className="min-w-0">
            <h3 className="mb-4 text-sm font-semibold">
              <Trans>Din 100 de voturi valabile</Trans>
            </h3>
            <HundredVotes rows={only.view.rows} />
          </div>
        ) : null}
      </div>
    </ResultBand>
  )
}
