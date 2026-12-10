import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link2 } from 'lucide-react'
import { withParliamentSiteKeys } from '@/features/parliament/lib/parliament-list-address'
import { estimateBlockSize } from '@/features/parliament/lib/stenogram-theme'
import { segmentDomId } from '@/features/parliament/lib/stenogram-toc'
import { cn } from '@/lib/utils'
import type { ParliamentStenogramSegment, ParliamentStenogramSession } from '@/schemas/parliament'
import { momentKindOf, type SittingSpeaker } from './stenogram-sitting.model'

/**
 * The transcript, redrawn for reading. The rules of today's document hold: blocks in the printed order, each with its
 * position's id and `tabIndex={-1}` so every jump lands focus where the eye goes; a linked contribution is highlighted
 * in place, never isolated; the printed name is the name shown, a link only when the source resolved a mandate.
 *
 * What changes is the drawing:
 *   - a turn opens with a head — the printed name (not underlined), the group in grey — and its paragraphs are
 *     paragraphs, not one pre-wrapped run with blank lines;
 *   - a chair's FIRST turn says „a condus ședința", a fact about the speaker. Not every turn, and no quieter text: the
 *     notes do not say which turns were spoken from the chair (one can speak before taking it), so no turn is marked
 *     as procedure;
 *   - a note („Consemnare") is an indented grey line in italics, no box; a pause is a rule across the column; the
 *     start and the end carry the clock times the session serves;
 *   - an agenda heading the source printed opens a section;
 *   - each turn's permanent address (`/parlament/stenograme/$speechKey`) is a quiet link icon at the head's end.
 */

// As the real reader: every block stays in the DOM (anchors, Ctrl+F, print), and the browser skips laying out the
// ones off screen. Off for print, where every block is laid out.
const CONTAIN = '[content-visibility:auto] print:[content-visibility:visible]'

function paragraphsOf(text: string): readonly string[] {
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
}

function SpeakerName({ segment }: { readonly segment: ParliamentStenogramSegment }) {
  const mandateKey = segment.mandateKey ?? segment.member?.mandateKey
  const name = segment.speakerName ?? ''
  if (mandateKey) {
    return (
      <Link
        to="/parlament/membri/$memberId/interventii"
        params={{ memberId: mandateKey }}
        search={withParliamentSiteKeys({}) as never}
        className="font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {name}
      </Link>
    )
  }
  return <span className="font-semibold text-foreground">{name}</span>
}

/** Why a printed name is not a link: a guest is told in words; the two unknowns stay for screen readers. */
function SpeakerAbsence({ segment }: { readonly segment: ParliamentStenogramSegment }) {
  if (segment.mandateKey ?? segment.member?.mandateKey) return null
  switch (segment.speakerResolution) {
    case 'NON_MEMBER_CAPACITY':
      return (
        <span className="text-sm text-muted-foreground">
          {t`invitat`}
          <span className="sr-only"> — {t`Sursa a consemnat această intervenție în afara unui mandat parlamentar (membru al Guvernului, oficial sau invitat).`}</span>
        </span>
      )
    case 'AMBIGUOUS':
      return <span className="sr-only">{t`Mai mulți parlamentari poartă acest nume în legislatura respectivă; sursa nu permite alegerea între ei.`}</span>
    default:
      return <span className="sr-only">{t`Vorbitorul nu a putut fi identificat pe baza a ceea ce publică sursa.`}</span>
  }
}

function TurnLink({ speechKey, onPick }: { readonly speechKey: string; readonly onPick: (speechKey: string) => void }) {
  return (
    <Link
      to="/parlament/stenograme/$speechKey"
      params={{ speechKey }}
      search={withParliamentSiteKeys({}) as never}
      // In the prototype a click highlights the turn in place (the real page's `?interventie=`); the address itself is
      // the permanent one, to copy or open in a new tab.
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
        event.preventDefault()
        onPick(speechKey)
      }}
      aria-label={t`Linkul acestei intervenții`}
      className="ml-auto inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground opacity-60 transition-opacity hover:bg-muted hover:text-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
    >
      <Link2 aria-hidden="true" className="size-4" />
    </Link>
  )
}

function Turn({
  segment,
  speaker,
  selected,
  onPick,
}: {
  readonly segment: ParliamentStenogramSegment
  readonly speaker: SittingSpeaker | undefined
  readonly selected: boolean
  readonly onPick: (speechKey: string) => void
}) {
  // Once per speaker, on the first turn: who chaired is a fact about the sitting, not about each turn.
  const chair = speaker?.chair === true && speaker.firstPosition === segment.position
  return (
    <article
      id={segmentDomId(segment.position)}
      tabIndex={-1}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'scroll-mt-24 border-t border-border/60 py-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring print:break-inside-avoid',
        CONTAIN,
        selected && '-mx-3 border-l-2 border-l-primary bg-muted/50 px-3',
      )}
      style={{ containIntrinsicSize: estimateBlockSize(segment) }}
    >
      {selected ? (
        <p className="mb-1.5 text-xs font-semibold text-primary print:hidden">
          <Trans>Intervenția din link</Trans>
        </p>
      ) : null}
      <header className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-0.5">
        {segment.speakerName ? <SpeakerName segment={segment} /> : <span className="text-sm text-muted-foreground">{t`Vorbitor netipărit în stenogramă`}</span>}
        {speaker?.group ? <span className="text-sm text-muted-foreground">{speaker.group}</span> : null}
        {chair ? <span className="text-sm text-muted-foreground">· {t`a condus ședința`}</span> : null}
        <SpeakerAbsence segment={segment} />
        {segment.speechKey ? <TurnLink speechKey={segment.speechKey} onPick={onPick} /> : null}
      </header>
      <div className="mt-1.5 max-w-[68ch] space-y-3 text-[1.0625rem] leading-[1.7] text-foreground">
        {paragraphsOf(segment.text).map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </article>
  )
}

function Note({ segment, session }: { readonly segment: ParliamentStenogramSegment; readonly session: ParliamentStenogramSession }) {
  const kind = momentKindOf(segment.text)
  if (kind === 'pause') {
    return (
      <div id={segmentDomId(segment.position)} tabIndex={-1} className="flex scroll-mt-24 items-center gap-4 py-6 text-sm text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        <span className="italic">{paragraphsOf(segment.text)[0]}</span>
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        {paragraphsOf(segment.text).length > 1 ? <span className="sr-only">{paragraphsOf(segment.text).slice(1).join(' ')}</span> : null}
      </div>
    )
  }
  const time = kind === 'start' ? session.startTimeText : kind === 'end' ? session.endTimeText : undefined
  return (
    <div
      id={segmentDomId(segment.position)}
      tabIndex={-1}
      className={cn('grid scroll-mt-24 grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 border-t border-border/60 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring', CONTAIN)}
      style={{ containIntrinsicSize: estimateBlockSize(segment) }}
    >
      <span className="pt-0.5 text-sm font-semibold tabular-nums text-foreground">{time ?? ''}</span>
      <div className="max-w-[68ch] space-y-2 border-l border-border pl-4 text-[0.9375rem] italic leading-relaxed text-muted-foreground">
        <span className="sr-only">{t`Consemnare:`} </span>
        {paragraphsOf(segment.text).map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </div>
  )
}

export function SittingDocument({
  segments,
  session,
  speakerByName,
  selectedPosition,
  onPick,
}: {
  readonly segments: readonly ParliamentStenogramSegment[]
  readonly session: ParliamentStenogramSession
  readonly speakerByName: ReadonlyMap<string, SittingSpeaker>
  readonly selectedPosition: number | undefined
  readonly onPick: (speechKey: string) => void
}) {
  return (
    <div className="border-b border-border/60">
      {segments.map((segment) => {
        if (segment.kind === 'AGENDA_HEADING') {
          return (
            <div key={segment.segmentKey} className="mt-6 border-t-2 border-foreground pb-2 pt-4 first:mt-0">
              <p className="text-xs font-medium text-muted-foreground">{t`Punct pe ordinea de zi`}</p>
              <h3 id={segmentDomId(segment.position)} tabIndex={-1} className="mt-1 max-w-[60ch] scroll-mt-24 text-lg font-semibold leading-snug text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {segment.text}
              </h3>
            </div>
          )
        }
        if (segment.kind === 'CONTEXT') return <Note key={segment.segmentKey} segment={segment} session={session} />
        if (segment.kind === 'VOTE_RESULT') {
          return (
            <div
              key={segment.segmentKey}
              id={segmentDomId(segment.position)}
              tabIndex={-1}
              className="scroll-mt-24 border-t border-border/60 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <p className="text-xs font-medium text-muted-foreground">{t`Rezultat de vot`}</p>
              <p className="mt-1 max-w-[68ch] whitespace-pre-wrap text-[0.9375rem] leading-relaxed text-foreground">{segment.text}</p>
            </div>
          )
        }
        return (
          <Turn
            key={segment.segmentKey}
            segment={segment}
            speaker={segment.speakerName ? speakerByName.get(segment.speakerName) : undefined}
            selected={segment.position === selectedPosition}
            onPick={onPick}
          />
        )
      })}
    </div>
  )
}
