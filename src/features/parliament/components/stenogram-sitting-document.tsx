import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ParliamentStenogramSegment, ParliamentStenogramSession } from '@/schemas/parliament'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import { momentKindOf, type SittingSpeaker } from '../lib/stenogram-sitting-model'
import { estimateBlockSize } from '../lib/stenogram-theme'
import { segmentDomId } from '../lib/stenogram-toc'

/**
 * The transcript, in the printed order. Every block keeps its position's id and `tabIndex={-1}`, so a jump lands focus
 * where the eye goes; a linked contribution is highlighted in place, never isolated; the printed name is the name
 * shown, a link only when the source resolved a mandate.
 *
 *   - a turn opens with a head: the printed name (not underlined), the group in grey, and the quiet link to the turn's
 *     permanent address (`/parlament/stenograme/$speechKey`); its paragraphs are paragraphs;
 *   - a chair's FIRST turn says „a condus ședința", once: the notes do not say which turns were spoken from the chair;
 *   - a note („Consemnare") is an indented grey line in italics; a pause is a rule across the column; the start and the
 *     end carry the clock times the session serves;
 *   - an agenda heading the source printed opens a section.
 */

// Every block stays in the DOM (anchors, Ctrl+F, print); the browser skips laying out the ones off screen. Off for
// print, where every block is laid out.
const CONTAIN = '[content-visibility:auto] print:[content-visibility:visible] print:[contain-intrinsic-size:auto]'
const FOCUS = 'scroll-mt-24 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring print:scroll-mt-0'

function paragraphsOf(text: string): readonly string[] {
  return text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
}

function mandateOf(segment: ParliamentStenogramSegment): string | undefined {
  return segment.mandateKey ?? segment.member?.mandateKey
}

/** The printed name; a link to the member only when the source resolved the turn to a mandate, never from the name. */
function SpeakerName({ segment }: { readonly segment: ParliamentStenogramSegment }) {
  const mandateKey = mandateOf(segment)
  const name = segment.speakerName ?? ''
  if (mandateKey) {
    return (
      <Link
        to="/parlament/membri/$memberId/interventii"
        params={{ memberId: mandateKey }}
        search={withParliamentSiteKeys({}) as never}
        className="font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:text-black"
      >
        {name}
      </Link>
    )
  }
  return <span className="font-semibold text-foreground print:text-black">{name}</span>
}

/** Why a printed name is not a link: a guest is told in words; the two unknowns stay for screen readers. */
function SpeakerAbsence({ segment }: { readonly segment: ParliamentStenogramSegment }) {
  if (mandateOf(segment)) return null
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
    case 'UNRESOLVED':
      return <span className="sr-only">{t`Vorbitorul nu a putut fi identificat pe baza a ceea ce publică sursa.`}</span>
    default:
      return <span className="sr-only">{t`Sursa nu a identificat acest vorbitor ca membru al Parlamentului.`}</span>
  }
}

/**
 * The turn's permanent address. A plain click highlights the turn in place (`?interventie=`, the same address the
 * permanent one forwards to); a new tab or a copied link opens the permanent address itself.
 */
function TurnLink({ speechKey, speakerName, onPick }: { readonly speechKey: string; readonly speakerName: string | undefined; readonly onPick: (speechKey: string) => void }) {
  return (
    <Link
      to="/parlament/stenograme/$speechKey"
      params={{ speechKey }}
      search={withParliamentSiteKeys({}) as never}
      // A plain click stays on this page (`onPick`): hovering must not run the speech page's loader.
      preload={false}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
        event.preventDefault()
        onPick(speechKey)
      }}
      // Each turn's link is named by its speaker, so a list of links is not sixty identical names.
      aria-label={speakerName ? t`Linkul intervenției: ${speakerName}` : t`Linkul acestei intervenții`}
      className="ml-auto inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground opacity-60 transition-opacity hover:bg-muted hover:text-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"
    >
      <Link2 aria-hidden="true" className="size-4" />
    </Link>
  )
}

function Turn({
  segment,
  speaker,
  group,
  selected,
  onPick,
}: {
  readonly segment: ParliamentStenogramSegment
  readonly speaker: SittingSpeaker | undefined
  readonly group: string | undefined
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
      data-segment-kind={segment.kind}
      className={cn('border-t border-border/60 py-5 print:break-inside-avoid print:py-3', FOCUS, CONTAIN, selected && '-mx-3 border-l-2 border-l-primary bg-muted/50 px-3 print:mx-0 print:bg-transparent print:px-0')}
      style={{ containIntrinsicSize: estimateBlockSize(segment) }}
    >
      {selected ? (
        <p className="mb-1.5 text-xs font-semibold text-primary print:hidden">
          <Trans>Intervenția din link</Trans>
        </p>
      ) : null}
      <header className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-0.5">
        {segment.speakerName ? <SpeakerName segment={segment} /> : <span className="text-sm text-muted-foreground">{t`Vorbitor netipărit în stenogramă`}</span>}
        {/* Today's group: the panel beside the text says so, and paper has no panel. */}
        {group ? <span className="text-sm text-muted-foreground print:hidden">{group}</span> : null}
        {chair ? <span className="text-sm text-muted-foreground">· {t`a condus ședința`}</span> : null}
        {segment.speakerName ? <SpeakerAbsence segment={segment} /> : null}
        {segment.speechKey ? <TurnLink speechKey={segment.speechKey} speakerName={segment.speakerName} onPick={onPick} /> : null}
      </header>
      <div className="mt-1.5 max-w-[68ch] space-y-3 text-[1.0625rem] leading-[1.7] text-foreground print:max-w-none print:text-[11pt] print:leading-6 print:text-black">
        {paragraphsOf(segment.text).map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </article>
  )
}

function Note({ segment, session }: { readonly segment: ParliamentStenogramSegment; readonly session: ParliamentStenogramSession }) {
  const kind = momentKindOf(segment.text)
  const paragraphs = paragraphsOf(segment.text)
  if (kind === 'pause') {
    return (
      <div id={segmentDomId(segment.position)} tabIndex={-1} className={cn('py-6 text-sm text-muted-foreground', FOCUS)}>
        <div className="flex items-center gap-4">
          <span aria-hidden="true" className="h-px flex-1 bg-border" />
          <p className="italic">{paragraphs[0]}</p>
          <span aria-hidden="true" className="h-px flex-1 bg-border" />
        </div>
        {/* Usually who took the chair after the pause. */}
        {paragraphs.slice(1).map((paragraph, index) => (
          <p key={index} className="mx-auto mt-2 max-w-[60ch] text-center italic leading-relaxed">
            {paragraph}
          </p>
        ))}
      </div>
    )
  }
  const time = kind === 'start' ? session.startTimeText : kind === 'end' ? session.endTimeText : undefined
  return (
    <div
      id={segmentDomId(segment.position)}
      tabIndex={-1}
      className={cn('grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 border-t border-border/60 py-4 print:break-inside-avoid', FOCUS, CONTAIN)}
      style={{ containIntrinsicSize: estimateBlockSize(segment) }}
    >
      <span className="pt-0.5 text-sm font-semibold tabular-nums text-foreground">{time ?? ''}</span>
      <div className="max-w-[68ch] space-y-2 border-l border-border pl-4 text-[0.9375rem] italic leading-relaxed text-muted-foreground">
        <span className="sr-only">{t`Consemnare:`} </span>
        {paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </div>
  )
}

export function StenogramSittingDocument({
  segments,
  session,
  speakerByName,
  groupOf,
  selectedPosition,
  onPick,
}: {
  /** The VISIBLE blocks, in the printed order: the whole sitting, or the excerpt the filter names. */
  readonly segments: readonly ParliamentStenogramSegment[]
  readonly session: ParliamentStenogramSession
  readonly speakerByName: ReadonlyMap<string, SittingSpeaker>
  readonly groupOf: ReadonlyMap<string, string>
  /** The block named by `?interventie=`: highlighted, never isolated. */
  readonly selectedPosition: number | undefined
  readonly onPick: (speechKey: string) => void
}) {
  return (
    <div className="border-b border-border/60">
      {segments.map((segment) => {
        if (segment.kind === 'AGENDA_HEADING') {
          return (
            <div key={segment.segmentKey} className="mt-6 border-t-2 border-foreground pb-2 pt-4 first:mt-0 print:break-after-avoid">
              <p className="text-xs font-medium text-muted-foreground">{t`Punct pe ordinea de zi`}</p>
              <h3 id={segmentDomId(segment.position)} tabIndex={-1} className={cn('mt-1 max-w-[60ch] text-lg font-semibold leading-snug text-foreground', FOCUS)}>
                {segment.text}
              </h3>
            </div>
          )
        }
        if (segment.kind === 'CONTEXT') return <Note key={segment.segmentKey} segment={segment} session={session} />
        if (segment.kind === 'VOTE_RESULT') {
          return (
            <div key={segment.segmentKey} id={segmentDomId(segment.position)} tabIndex={-1} className={cn('border-t border-border/60 py-4', FOCUS)}>
              <p className="text-xs font-medium text-muted-foreground">{t`Rezultat de vot`}</p>
              <p className="mt-1 max-w-[68ch] whitespace-pre-wrap text-[0.9375rem] leading-relaxed text-foreground">{segment.text}</p>
            </div>
          )
        }
        const speaker = segment.speakerName ? speakerByName.get(segment.speakerName.trim()) : undefined
        return (
          <Turn
            key={segment.segmentKey}
            segment={segment}
            speaker={speaker}
            group={speaker?.mandateKey ? groupOf.get(speaker.mandateKey) : undefined}
            selected={segment.position === selectedPosition}
            onPick={onPick}
          />
        )
      })}
    </div>
  )
}
