import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import type { ParliamentStenogramReaderSearch } from '@/schemas/parliament'
import { useStenogramSitting, type StenogramSittingModel } from '../hooks/use-stenogram-sitting'
import { classifyStenogramFailure } from '../lib/parliament-stenogram-error'
import { promisesFullText } from '../lib/stenogram-sitting-heading'
import { ParliamentStenogramFilterNotice } from './parliament-stenogram-filter-notice'
import { ParliamentToTopButton } from './parliament-to-top-button'
import { StenogramSittingDayCard } from './stenogram-sitting-day-card'
import { StenogramSittingDocument } from './stenogram-sitting-document'
import { SITTING_TOP_ID, StenogramSittingFailure, StenogramSittingFoot, StenogramSittingFrame, StenogramSittingHead, StenogramSittingPending } from './stenogram-sitting-head'
import { SPEAKERS_TITLE_ID, StenogramSittingSpeakers } from './stenogram-sitting-speakers'

/** The reading column: a landmark of its own. */
const READING_REGION_ID = 'stenogram-reading'

/** The notices above the text: an unresolved link, and the excerpt notice while a filter is on (printed too). */
function ReadingNotices({ model }: { readonly model: StenogramSittingModel }) {
  return (
    <>
      {model.unresolvedInterventie ? (
        <p className="mb-4 border-l-2 border-foreground/60 bg-muted/40 px-4 py-3 text-sm text-foreground">
          <Trans>Nu am putut localiza intervenția din link în această stenogramă.</Trans>
        </p>
      ) : null}
      {model.filterActive ? (
        <ParliamentStenogramFilterNotice
          className="mb-4"
          selected={model.speakerSelection}
          visibleCount={model.visibleContributions}
          totalCount={model.totalContributions}
          linkedOutsideExcerpt={model.selectedHiddenByFilter}
          onClear={model.clearSpeakers}
        />
      ) : null}
    </>
  )
}

function SittingReading({ model }: { readonly model: StenogramSittingModel }) {
  const session = model.session
  if (!session) return null
  return (
    <section aria-labelledby="stenogram-sitting-text-title" className="border-b print:border-b-0">
      <RuledFrame className="py-8 sm:py-10 print:py-0">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_21rem] print:block">
          {/* First in the reading order (keyboard, screen reader): the filter comes before the text it narrows. On a phone
              it stands above the text; from `lg` the grid places it beside it, sticky. Until the page's margin clears the
              way back to the top (fixed in the corner, its top 7.5rem over the window's foot) the panel ends above it. */}
          {model.speakers.length > 0 ? (
            <aside
              aria-labelledby={SPEAKERS_TITLE_ID}
              className="border-y py-5 lg:sticky lg:top-4 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-9rem)] min-[84rem]:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:border-y-0 lg:border-l lg:py-0 lg:pl-6 print:hidden"
            >
              <StenogramSittingSpeakers model={model} />
            </aside>
          ) : null}
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <div className="print:sr-only">
              <HubSectionHead
                titleId="stenogram-sitting-text-title"
                title={t`Stenograma`}
                lede={model.filterActive
                  ? t`Extras cu intervențiile vorbitorilor selectați.`
                  : session.availability === 'PARTIAL'
                    ? t`Transcriere parțială, în ordinea din stenograma oficială.`
                    : promisesFullText(session.chamber)
                      ? t`Textul integral, în ordinea din stenograma oficială. Fiecare intervenție are linkul ei.`
                      : t`Textul, în ordinea din stenograma oficială. Fiecare intervenție are linkul ei.`}
              />
            </div>
            <div className="mt-6 print:mt-0">
              <ReadingNotices model={model} />
              <section id={READING_REGION_ID} tabIndex={-1} aria-label={t`Textul ședinței`} className="min-w-0 focus:outline-none">
                <StenogramSittingDocument
                  segments={model.visibleSegments}
                  session={session}
                  speakerByName={model.speakerByName}
                  groupOf={model.day.groupOf}
                  selectedPosition={model.selectedPosition}
                  onPick={model.pickContribution}
                />
              </section>
            </div>
          </div>
        </div>
      </RuledFrame>
    </section>
  )
}

/**
 * `/parlament/stenograme/sedinte/$sessionKey`: one sitting, summary first (owner, 10 Dec 2026, variant A). The head
 * says what the sitting was (chamber, weekday, the name built from the date and chamber, times, chairs and pauses, the
 * figures, the course of the sitting, the source, copy and print) beside the day card (the agenda, the same day's
 * votes); the transcript follows, with „Cine a vorbit" beside it, which is also the speaker filter.
 *
 * The server seeds the whole transcript, so the HTML carries the name, the head line, the turn and speaker figures and
 * the text. The roster, the plan and the votes are read in the browser (`useStenogramSittingDay`).
 *
 * The transcript arrives as ONE complete response: no paging, no „load the rest", so the filter, print and the counts
 * never operate on a prefix. `?vorbitori=` is the only narrowing, and it is loud: a counted excerpt notice that is
 * printed too, and one click back to the whole sitting.
 */
export function ParliamentStenogramReaderPage({ sessionKey, search }: { readonly sessionKey: string; readonly search: ParliamentStenogramReaderSearch }) {
  const model = useStenogramSitting({ sessionKey, search })
  const { transcript, session } = model

  if (transcript.isPending && !transcript.isError) {
    return (
      <StenogramSittingFrame>
        <StenogramSittingPending />
      </StenogramSittingFrame>
    )
  }

  // A SOURCE_ONLY sitting arrives here as a typed TRANSCRIPT_UNAVAILABLE that carries the sitting itself, so the page
  // names it and links its official source; „no such sitting" and „a failed read" are told apart in words.
  if (transcript.isError || !transcript.data || !session) {
    return (
      <StenogramSittingFrame>
        <StenogramSittingFailure failure={classifyStenogramFailure(transcript.error)} onRetry={() => void transcript.refetch()} />
      </StenogramSittingFrame>
    )
  }

  return (
    <StenogramSittingFrame>
      <StenogramSittingHead model={model} aside={<StenogramSittingDayCard model={model} />} />
      <SittingReading model={model} />
      <StenogramSittingFoot model={model} />
      {/* The way back to the sitting's name, in the corner (owner, 10 Dec 2026): it replaces the button at the text's end. */}
      <ParliamentToTopButton targetId={SITTING_TOP_ID} />
    </StenogramSittingFrame>
  )
}
