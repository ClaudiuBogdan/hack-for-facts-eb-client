import { useMemo, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Info } from 'lucide-react'
import { Sheet } from '@/components/ui/sheet'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import type { ParliamentSearchIndex, ParliamentSpeechesSearch } from '@/schemas/parliament'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { useStenogrameSittings, useStenogrameSpeeches } from '../hooks/use-stenograme-lists'
import { useStenogrameModel, type StenogrameModel } from '../hooks/use-stenograme-model'
import { useTranscriptGaps } from '../hooks/use-transcript-gaps'
import { listReadFailure } from '../lib/list-read-failure'
import { buildParliamentSpeechesFilter, expectedSearchDepth, speechWindowDays } from '../lib/parliament-speeches-filter'
import { classifyStenogramFailure } from '../lib/parliament-stenogram-error'
import { buildStenogramSessionsFilter } from '../lib/parliament-stenogram-filter'
import { bucharestDay, isoOf, lastQuarterOf } from '../lib/stenograme-dates'
import { formatStenogramTotal } from '../lib/stenogram-presentation'
import { chambersInView, transcriptGapsInView } from '../lib/transcript-gap'
import { ListLaterPageFailed } from './list-later-page-failed'
import { ParliamentListSourceLine } from './parliament-list-kit'
import { StenogrameCalendar } from './stenograme-calendar'
import { StenogrameActiveChips, StenogrameFilterLink, StenogrameToolbar } from './stenograme-controls'
import { StenogrameFilterSheet } from './stenograme-filter-sheet'
import { StenogrameJournal } from './stenograme-journal'
import { StenogrameHeadLine, StenogrameListEmpty, StenogrameListFailed, StenogrameListFoot, StenogrameListPending } from './stenograme-list-parts'
import { StenogrameFoundSpeeches, StenogrameSearchList } from './stenograme-search-list'
import { StenogrameSpeechGroups } from './stenograme-speech-groups'
import { TranscriptGapNotes } from './transcript-gap-notes'

type StenogrameListProps = {
  readonly model: StenogrameModel
  /** The day the note about missing transcripts is asked by (`loadTranscriptsList`): never from this page's clock. */
  readonly transcriptsDue: string
}

/**
 * `/parlament/stenograme` (owner, 9 Dec 2026: design B, journal by day). Two views, both in the address: the sittings
 * (default) as a journal, one row per day and one column per assembly, and the interventions under their sitting. One
 * bar pinned under the section bar from `sm`; one line over the rows (the count, the calendar's opener, the note
 * about the data); a chip only for a filter the bar does not show; every filter in the sheet.
 *
 * A speaker is a mandate (`vorbitor`, today's key) or a person across legislatures (`persoana`); a person's mandates
 * are read first, and the lists wait for them. An anonymous reader gets the first page (30 sittings, 20
 * interventions); more needs sign-in.
 */
export function ParliamentStenogramePage({ search, transcriptsDue }: { readonly search: ParliamentSpeechesSearch } & Pick<StenogrameListProps, 'transcriptsDue'>) {
  const model = useStenogrameModel(search)
  return (
    <div data-steno-page>
      <Sheet>
        <StenogrameToolbar model={model} />
        {model.view === 'sedinte' ? (
          <Sittings model={model} transcriptsDue={transcriptsDue} />
        ) : model.ranked ? (
          <FoundSpeeches model={model} transcriptsDue={transcriptsDue} />
        ) : (
          <Speeches model={model} transcriptsDue={transcriptsDue} />
        )}
        <StenogrameFilterSheet model={model} />
      </Sheet>
    </div>
  )
}

/** The list's source, beside the title from `lg` and at the foot on a phone (the frame's `source`). */
export function StenogrameSourceLine() {
  return (
    <ParliamentListSourceLine>
      <Trans>
        Sursa: stenogramele publicate de <span className="text-foreground">Camera Deputaților</span> și de <span className="text-foreground">Senat</span>. Fiecare rând duce și la
        pagina oficială.
      </Trans>
    </ParliamentListSourceLine>
  )
}

/** The calendar of days opens under the head line, above the rows it filters; closed until asked for. */
function useCalendar(model: StenogrameModel) {
  const [open, setOpen] = useState(Boolean(model.selectedDay))
  // The aggregate has no availability field: with that filter on, the days would describe another list (today's rule).
  // Nor does it know the ranked search: its words match titles, so its days would be others.
  const applies = model.view === 'interventii' || (model.search.disponibilitate === undefined && !model.q)
  return {
    control: applies ? { open, onToggle: () => setOpen((value) => !value) } : undefined,
    band: applies && open ? <StenogrameCalendar model={model} /> : null,
  }
}

/** Under the count, where a chamber's transcripts stop: only on a list that shows that chamber and goes past that day. */
function GapNotes({ model, transcriptsDue, lastDay }: StenogrameListProps & { readonly lastDay: string | undefined }) {
  const gaps = useTranscriptGaps(true, transcriptsDue)
  const { camera, vorbitor } = model.search
  if (speakerBlocks(model)) return null
  const chambers = chambersInView({ camera, mandateKeys: vorbitor ? [vorbitor] : model.mandateKeys, today: isoOf(new Date()) })
  return <TranscriptGapNotes gaps={transcriptGapsInView(gaps, { chambers, lastDay })} className="border-b py-3" />
}

/** The last day of the sittings and of the ranked search: a period wins over the year, and one without an end is open. */
function lastDayOf({ an, from, to }: ParliamentSpeechesSearch): string | undefined {
  if (from || to) return to
  return an === undefined ? undefined : `${String(an)}-12-31`
}

/** The person in `persoana` is not known yet: the lists cannot read. */
function speakerBlocks(model: StenogrameModel): boolean {
  return model.speaker.kind === 'person' && model.speaker.state !== 'ready'
}

/** The person in `persoana` before the lists can read: still loading (the rows' pulse), failed (with a retry), or not found. */
function SpeakerGate({ model, pendingLabel }: { readonly model: StenogrameModel; readonly pendingLabel: string }) {
  const { speaker } = model
  if (speaker.kind !== 'person' || speaker.state === 'ready') return null
  if (speaker.state === 'loading') return <StenogrameListPending label={pendingLabel} />
  if (speaker.state === 'failed') return <StenogrameListFailed title={t`Vorbitorul ales nu s-a încărcat.`} onRetry={speaker.retry} />
  return <StenogrameListEmpty onClear={() => model.commit({ persoana: undefined })}>{t`Vorbitorul din adresă nu a fost găsit în datele Parlamentului.`}</StenogrameListEmpty>
}

// ───────────────────────────────────────────────────────── sittings ──

/** The index can move between two pages of a search, so a row can come twice; the first place is the better one. */
function uniqueRows<Row>(rows: readonly Row[], keyOf: (row: Row) => string): readonly Row[] {
  const seen = new Set<string>()
  return rows.filter((row) => !seen.has(keyOf(row)) && seen.add(keyOf(row)))
}

/**
 * The line over a search: the order (`order`, while there are rows) and the index's day. No total: the search takes
 * whatever says any of the words, which is nearly every sitting, so a number would say nothing about the subject.
 */
function SearchHeadLine({ order, index }: { readonly order: string | undefined; readonly index: ParliamentSearchIndex | undefined }) {
  const locale = useParliamentLocale()
  const day = index?.asOf ? bucharestDay(index.asOf, locale) : undefined
  return (
    <>
      {order ? <span className="font-semibold text-foreground">{order}</span> : null}
      {order && day ? ' · ' : null}
      {day && index ? (index.stale ? t`căutare actualizată la ${day}; poate să nu cuprindă ședințele recente` : t`căutare actualizată la ${day}`) : null}
    </>
  )
}

function Sittings({ model, transcriptsDue }: StenogrameListProps) {
  const locale = useParliamentLocale()
  const filter = useMemo(() => buildStenogramSessionsFilter(model.search, { mandateKeys: model.mandateKeys }), [model.search, model.mandateKeys])
  const { data, isError, error, isFetchNextPageError, isRefetching, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useStenogrameSittings(filter, model.q, model.speakerReady)
  const calendar = useCalendar(model)
  const pages = data?.pages ?? []
  const sessions = model.q
    ? uniqueRows(
        pages.flatMap((page) => page.sessions),
        (session) => session.sessionKey,
      )
    : pages.flatMap((page) => page.sessions)
  const first = pages[0]
  // An anonymous reader gets the first page; a refused next page keeps the rows and shows the sign-in control.
  const gate = usePagingGate({ hasMore: hasNextPage, error })
  // A later page that failed keeps the rows read and says so at the foot; a refused one is the paging gate's.
  const readFailure = listReadFailure({ isError, error, isFetchNextPageError, isRefetching, rowCount: sessions.length })
  const failure = readFailure === 'list' ? classifyStenogramFailure(error) : null
  const filtered = model.activeCount > 0 || Boolean(model.q)
  const camera = model.search.camera
  const pendingLabel = t`Se încarcă lista de ședințe`
  const words = model.q ?? ''

  return (
    <>
      <StenogrameHeadLine calendar={calendar.control}>
        {first && model.speakerReady ? (
          model.q ? (
            <SearchHeadLine order={sessions.length > 0 ? t`Cele mai potrivite ședințe primele` : undefined} index={first.search} />
          ) : (
            <>
              <span className="font-semibold tabular-nums text-foreground">{formatStenogramTotal(first.total, first.totalEstimated, locale)}</span>{' '}
              {plural(first.total, { one: 'ședință', few: 'ședințe', other: 'de ședințe' })}
              {first.total > 1 ? <span className="hidden sm:inline">{t`, cele mai recente primele`}</span> : null}
            </>
          )
        ) : null}
      </StenogrameHeadLine>
      {calendar.band}
      <GapNotes model={model} transcriptsDue={transcriptsDue} lastDay={lastDayOf(model.search)} />
      {/* The chips stand under the calendar, just above the rows: a day clicked there adds one without moving the calendar. */}
      <StenogrameActiveChips model={model} />
      {speakerBlocks(model) ? (
        <SpeakerGate model={model} pendingLabel={pendingLabel} />
      ) : failure ? (
        failure.kind === 'search_unavailable' ? (
          // The text search over sittings has its own index; when it is down, that is said, never "no sittings".
          <StenogrameListFailed title={t`Căutarea în textul ședințelor nu este disponibilă acum.`} onRetry={() => void refetch()}>
            <p>{t`Lista de ședințe nu a putut fi căutată după text. Ședințele există; căutarea în intervenții merge separat.`}</p>
            <p>
              <StenogrameFilterLink
                patch={{ view: 'interventii', disponibilitate: undefined }}
                className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 sm:min-h-6"
              >
                {t`Caută „${words}” în intervenții`}
                <span aria-hidden="true">&nbsp;→</span>
              </StenogrameFilterLink>
            </p>
          </StenogrameListFailed>
        ) : (
          <StenogrameListFailed title={t`Lista de ședințe nu s-a încărcat.`} onRetry={failure.retryable ? () => void refetch() : undefined} />
        )
      ) : !first ? (
        // Nothing served yet: loading, or a read paused (offline) or not started. Never "nothing published".
        <StenogrameListPending label={pendingLabel} />
      ) : sessions.length === 0 ? (
        <StenogrameListEmpty onClear={filtered ? model.clearAll : undefined}>
          {filtered ? t`Nicio ședință nu corespunde criteriilor selectate.` : t`Nu există stenograme publicate.`}
        </StenogrameListEmpty>
      ) : (
        <>
          {model.q ? (
            <StenogrameSearchList sessions={sessions} />
          ) : (
            <StenogrameJournal sessions={sessions} chamber={camera ? (camera === 'camera' ? 'camera_deputatilor' : camera) : undefined} />
          )}
          {readFailure === 'later-page' ? (
            <ListLaterPageFailed className="pt-4" onRetry={() => void fetchNextPage()} isRetrying={isFetchingNextPage} />
          ) : (
            <StenogrameListFoot
              gate={gate}
              hasMore={hasNextPage}
              isFetching={isFetchingNextPage}
              onMore={() => void fetchNextPage()}
              moreLabel={model.q ? t`Mai multe ședințe` : t`Următoarele 30 de ședințe`}
            />
          )}
          {model.q && first.totalEstimated && !hasNextPage ? (
            <p className="pt-4 text-sm text-muted-foreground" data-steno-search-end>
              <Trans>Lista se oprește la primele 100 de ședințe. Alege o perioadă sau un vorbitor pentru altele.</Trans>
            </p>
          ) : null}
        </>
      )}
    </>
  )
}

// ───────────────────────────────────────────────────── interventions ──

/** A search ends at 200 speeches, in pages of 20: only a reader who has read them all is told so. */
const SEARCH_PAGES_MAX = 10

/**
 * The interventions under a text search (owner, 22 Dec 2026): the best matches out of every speech since 1996, all
 * years unless one is chosen. Where the API has no such search, the page shows `Speeches`, with its own.
 */
function FoundSpeeches({ model, transcriptsDue }: StenogrameListProps) {
  const { data, isError, error, isFetchNextPageError, isRefetching, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = model.speechSearch
  const { from, to } = model.search
  const pages = data?.pages ?? []
  const speeches = uniqueRows(
    pages.flatMap((page) => page.speeches),
    (speech) => speech.speechKey,
  )
  const first = pages[0]
  const gate = usePagingGate({ hasMore: hasNextPage, error })
  const readFailure = listReadFailure({ isError, error, isFetchNextPageError, isRefetching, rowCount: speeches.length })
  const failure = readFailure === 'list' ? classifyStenogramFailure(error) : null
  const pendingLabel = t`Se încarcă lista de intervenții`

  return (
    <>
      <StenogrameHeadLine>
        {first && model.speakerReady ? <SearchHeadLine order={speeches.length > 0 ? t`Cele mai potrivite intervenții primele` : undefined} index={first.search} /> : null}
      </StenogrameHeadLine>
      <GapNotes model={model} transcriptsDue={transcriptsDue} lastDay={lastDayOf(model.search)} />
      <StenogrameActiveChips model={model} />
      {speakerBlocks(model) ? (
        <SpeakerGate model={model} pendingLabel={pendingLabel} />
      ) : from && to && from > to ? (
        <StenogrameListFailed title={t`Data de început nu poate fi după data de sfârșit.`} />
      ) : failure ? (
        <StenogrameListFailed title={t`Lista de intervenții nu s-a încărcat.`} onRetry={failure.retryable ? () => void refetch() : undefined} />
      ) : !first ? (
        <StenogrameListPending label={pendingLabel} />
      ) : speeches.length === 0 ? (
        <StenogrameListEmpty onClear={model.clearAll}>{t`Nicio intervenție nu corespunde criteriilor selectate.`}</StenogrameListEmpty>
      ) : (
        <>
          <StenogrameFoundSpeeches speeches={speeches} />
          {readFailure === 'later-page' ? (
            <ListLaterPageFailed className="pt-4" onRetry={() => void fetchNextPage()} isRetrying={isFetchingNextPage} />
          ) : (
            <StenogrameListFoot gate={gate} hasMore={hasNextPage} isFetching={isFetchingNextPage} onMore={() => void fetchNextPage()} moreLabel={t`Mai multe intervenții`} />
          )}
          {!hasNextPage && pages.length >= SEARCH_PAGES_MAX ? (
            <p className="pt-4 text-sm text-muted-foreground" data-steno-search-end>
              <Trans>O căutare arată cel mult 200 de intervenții. Alege un an, o cameră sau un vorbitor pentru altele.</Trans>
            </p>
          ) : null}
        </>
      )}
    </>
  )
}

/**
 * How deep the words were searched, in one line under the count (the server's answer; a guess only until it comes).
 * Where only titles and summaries were searched, the line offers the step that reaches the full text: the last three
 * months of the year read (`readYear`, the period's when one is set).
 */
function DepthLine({ model, depth, readYear }: { readonly model: StenogrameModel; readonly depth: 'TITLE_SUMMARY' | 'FULL_TEXT'; readonly readYear: number }) {
  const year = String(readYear)
  const quarter = lastQuarterOf(readYear, new Date())
  const link = (
    <StenogrameFilterLink patch={quarter} className="font-medium text-foreground underline underline-offset-4">
      {t`caută în ultimele 3 luni din ${year}`}
    </StenogrameFilterLink>
  )
  return (
    <p role="note" className="flex items-start gap-2 border-y py-3 text-sm leading-relaxed text-muted-foreground" data-steno-depth>
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {depth === 'FULL_TEXT' ? (
        <span>
          <Trans>
            Căutarea include <span className="font-medium text-foreground">textul integral</span> al intervențiilor, acolo unde stenograma a fost încărcată.
          </Trans>
        </span>
      ) : model.speaker.kind === 'none' ? (
        <span>
          <Trans>
            Căutarea acoperă doar <span className="font-medium text-foreground">titlurile și rezumatele</span>. Textul integral se caută pentru un vorbitor sau pe cel mult 3 luni:{' '}
            {link}.
          </Trans>
        </span>
      ) : (
        // A person with several mandates: the server reads the full text for one mandate at a time only.
        <span>
          <Trans>
            Căutarea acoperă doar <span className="font-medium text-foreground">titlurile și rezumatele</span>. Textul integral se caută pe cel mult 3 luni: {link}.
          </Trans>
        </span>
      )}
    </p>
  )
}

function Speeches({ model, transcriptsDue }: StenogrameListProps) {
  const locale = useParliamentLocale()
  const filter = useMemo(() => buildParliamentSpeechesFilter(model.search, { year: model.year, mandateKeys: model.mandateKeys }), [model.search, model.year, model.mandateKeys])
  const range = filter?.spokenAt
  const days = range && speechWindowDays(range.gte, range.lte)
  const dateError = days === null
    ? t`Data de început nu poate fi după data de sfârșit.`
    : days !== undefined && days > 366 && !filter?.mandateKey
      ? t`Alege un interval de cel mult 366 de zile sau un vorbitor.`
      : undefined
  // Without a year in the address this is the current year's read, which the model has already asked (one key, one
  // request).
  const { data, isError, error, isFetchNextPageError, isRefetching, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useStenogrameSpeeches(filter, model.q, model.speakerReady && !dateError)
  const calendar = useCalendar(model)
  const pages = dateError || !model.yearReady ? [] : data?.pages ?? []
  const speeches = pages.flatMap((page) => page.speeches)
  const first = pages[0]
  // The year the list reads: the period's end when there is one, else its newest row's (a speaker's whole record).
  const newestDay = range?.lte ?? speeches[0]?.spokenAt
  const readYear = newestDay ? Number(newestDay.slice(0, 4)) : model.year
  const gate = usePagingGate({ hasMore: hasNextPage, error })
  // A later page that failed keeps the rows read and says so at the foot; a refused one is the paging gate's.
  const readFailure = listReadFailure({ isError, error, isFetchNextPageError, isRefetching, rowCount: speeches.length })
  const failure = readFailure === 'list' ? classifyStenogramFailure(error) : null
  const filtered = model.activeCount > 0 || Boolean(model.q)
  const depth = first?.searchDepth ?? expectedSearchDepth(model.search, { mandateKeys: model.mandateKeys })
  // With a speaker and no period, the list is the speaker's whole record: the year on the bar does not bound it.
  const allYears = model.speaker.kind !== 'none' && !model.search.from && !model.search.to
  const pendingLabel = t`Se încarcă lista de intervenții`
  const year = String(model.year)

  return (
    <>
      <StenogrameHeadLine calendar={calendar.control}>
        {first && model.speakerReady ? (
          <>
            <span className="font-semibold tabular-nums text-foreground">{formatStenogramTotal(first.total, first.totalEstimated, locale)}</span>{' '}
            {plural(first.total, { one: 'intervenție', few: 'intervenții', other: 'de intervenții' })}
            {allYears ? t`, din toți anii` : null}
            {first.total > 1 ? <span className="hidden sm:inline">{t`, cele mai recente primele`}</span> : null}
          </>
        ) : null}
      </StenogrameHeadLine>
      {calendar.band}
      {model.q && first ? <DepthLine model={model} depth={depth} readYear={readYear} /> : null}
      {/* This list bounds itself: a start alone ends with its year, and the page may have picked the year. */}
      <GapNotes model={model} transcriptsDue={transcriptsDue} lastDay={range?.lte} />
      <StenogrameActiveChips model={model} />
      {speakerBlocks(model) ? (
        <SpeakerGate model={model} pendingLabel={pendingLabel} />
      ) : dateError ? (
        <StenogrameListFailed title={dateError} />
      ) : failure ? (
        <StenogrameListFailed title={t`Lista de intervenții nu s-a încărcat.`} onRetry={failure.retryable ? () => void refetch() : undefined} />
      ) : !first ? (
        // Nothing served yet: loading, waiting for the year, or a read paused (offline). Never "nothing recorded".
        <StenogrameListPending label={pendingLabel} />
      ) : speeches.length === 0 ? (
        <StenogrameListEmpty onClear={filtered ? model.clearAll : undefined}>
          {filtered ? t`Nicio intervenție nu corespunde criteriilor selectate.` : t`Nu există intervenții consemnate pentru anul ${year}.`}
        </StenogrameListEmpty>
      ) : (
        <>
          <StenogrameSpeechGroups speeches={speeches} />
          {readFailure === 'later-page' ? (
            <ListLaterPageFailed className="pt-4" onRetry={() => void fetchNextPage()} isRetrying={isFetchingNextPage} />
          ) : (
            <StenogrameListFoot gate={gate} hasMore={hasNextPage} isFetching={isFetchingNextPage} onMore={() => void fetchNextPage()} moreLabel={t`Următoarele 20 de intervenții`} />
          )}
        </>
      )}
    </>
  )
}
