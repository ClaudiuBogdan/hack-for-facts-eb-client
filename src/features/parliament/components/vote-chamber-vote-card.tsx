import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import type { ParliamentVoteSummary } from '@/schemas/parliament'
import { cn } from '@/lib/utils'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import {
  formatVoteMoment,
  getOutcomeLabel,
  getVoteChamberLabel,
  toVoteDetailChamberParam,
  getRecordTitle,
} from '../lib/formatting'
import {
  VOTE_OUTCOME_STRIPE_CLASS_NAMES,
  parliamentVoteCardClassName,
  parliamentVoteCardDividerClassName,
} from '../lib/hub-theme'
import {
  BillVoteRoleBadge,
  getVoteTallySubjectNote,
} from './bill-vote-role-badge'
import { ParliamentCardChevron } from './parliament-card-chevron'
import { VoteKindChip } from './vote-kind-chip'

type Props = {
  readonly vote: ParliamentVoteSummary
  readonly className?: string
  /**
   * Set ONLY when the card sits on a bill page. Every related vote carries the
   * BILL's title, so on that surface the title identifies nothing and the card
   * needs the chamber and the edge's role to be tellable apart. The votes hub
   * omits this: there the panel already states the chamber, and a vote listed on
   * its own has no bill-relative role.
   */
  readonly billContext?: { readonly linkRole?: string }
}

type TallyColumnProps = {
  readonly label: string
  readonly count: number
  readonly icon: 'up' | 'down'
  readonly className?: string
}

/** Single pentru / împotrivă column — UK Parliament division grid cell */
function VoteTallyColumn({ label, count, icon, className }: TallyColumnProps) {
  const Icon = icon === 'up' ? ThumbsUp : ThumbsDown

  return (
    <div className={cn('flex min-h-[4.75rem] flex-col justify-center py-3.5 sm:py-4', className)}>
      <p className="text-sm leading-none text-parliament-muted">
        {label}
      </p>
      <div className="mt-2.5 flex items-center gap-2">
        <span className="text-[1.75rem] font-bold leading-none tabular-nums text-parliament-fg sm:text-[2rem]">
          {count}
        </span>
        <Icon
          className="h-[1.125rem] w-[1.125rem] shrink-0 text-parliament-faint"
          strokeWidth={1.75}
          aria-hidden
        />
      </div>
    </div>
  )
}

/** UK Parliament division card — border color reflects vote outcome */
export function VoteChamberVoteCard({ vote, className, billContext }: Props) {
  const locale = useParliamentLocale()
  const outcomeLabel = getOutcomeLabel(vote.outcome)
  const moment = formatVoteMoment(vote, locale)
  // The accent reads the DIVISION's result, always — same rule on every surface.
  // What the division did to the BILL is a different fact, and the badge states
  // it in words rather than recolouring the bar to mean two things at once.
  const tallySubjectNote = billContext
    ? getVoteTallySubjectNote(billContext.linkRole, vote.outcome, vote.voteSubject)
    : undefined

  // What the card leads with depends on what the reader already knows.
  //
  // On a BILL page the bill is the context, so `title` — which IS the bill's
  // title on every related vote — says nothing; the chamber's own subject label
  // leads and the title is dropped as pure repetition. On the votes hub the
  // opposite holds: the bill is the thing being identified, so the title leads
  // and the subject explains underneath. Where the source printed no label (a
  // large minority) both fall back to the title, which is always true.
  const subject = vote.voteSubject
  const heading = billContext && subject ? subject : getRecordTitle(vote)
  const subheading = billContext ? undefined : subject

  return (
    <Link
      to="/parlament/voturi/$chamber/$voteId"
      search={parliamentSiteKeys as never}
      params={{
        chamber: toVoteDetailChamberParam(vote.chamber),
        voteId: vote.voteId,
      }}
      className={cn(parliamentVoteCardClassName, className)}
      // Title, subject, CHAMBER, the day with the printed hour, and the counts —
      // because title+subject is not enough to be unique. Review measured 240
      // groups of same-title, same-subject, same-outcome links covering 534
      // votes, worst case nine on one bill on a single day: they would all have
      // announced identically. The Senate prints no hour: there the counts do it.
      aria-label={[
        getRecordTitle(vote),
        subject,
        getVoteChamberLabel(vote.chamber),
        moment,
        `${t`Pentru`} ${vote.tally.pentru}, ${t`Împotrivă`} ${vote.tally.impotriva}`,
        outcomeLabel,
      ]
        .filter(Boolean)
        .join(' — ')}
    >
      <span
        className={cn('w-[5px] shrink-0 self-stretch', VOTE_OUTCOME_STRIPE_CLASS_NAMES[vote.outcome])}
        aria-hidden
      />

      {/* A column, so the meta footer can be pushed to the card's floor. Side
          by side these cards carry different numbers of rows — one may explain
          what a „Pentru" was cast for — and a footer left at its natural height
          made the same fact sit at two different levels across the pair. */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div
          className={cn(
            'flex min-h-[3.5rem] items-center gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4',
            parliamentVoteCardDividerClassName,
          )}
        >
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold leading-snug text-parliament-fg group-hover:underline sm:text-lg">
              {heading}
            </h3>
            {subheading ? (
              <p className="mt-1 text-sm leading-5 text-parliament-muted">
                {subheading}
              </p>
            ) : null}
            {/* On a bill page the heading is normally the division's subject, so
                a card falling back to the bill title looks the same as one whose
                subject happens to BE that text. Saying which is which costs one
                muted line and removes the ambiguity the fallback created. */}
            {billContext && !subject ? (
              <p className="mt-1 text-sm italic leading-5 text-parliament-muted">
                {t`Subiectul votului nu a fost consemnat de sursă`}
              </p>
            ) : null}
          </div>
          <ParliamentCardChevron className="shrink-0 text-parliament-muted" />
        </div>

        <div
          className={cn(
            'grid grid-cols-2 divide-x',
            parliamentVoteCardDividerClassName,
          )}
        >
          <VoteTallyColumn
            label={t`Pentru`}
            count={vote.tally.pentru}
            icon="up"
            className="px-4 sm:px-5"
          />
          <VoteTallyColumn
            label={t`Împotrivă`}
            count={vote.tally.impotriva}
            icon="down"
            className="px-4 sm:px-5"
          />
        </div>

        {/* Directly under the numbers it rescues: what a „Pentru" was cast FOR,
            printed only when the ballot direction and the bill's fate disagree. */}
        {tallySubjectNote ? (
          <p
            className={cn(
              'border-t px-4 py-2 text-sm leading-5 text-parliament-muted sm:px-5',
              parliamentVoteCardDividerClassName,
            )}
          >
            {tallySubjectNote}
          </p>
        ) : null}

        {/* The footer carries the WHEN on the left and, on a bill page, the
            WHAT on the right — the badge rides in space the meta line was
            already leaving empty, so it costs the card no height and keeps the
            title block to the title. */}
        <div
          className={cn(
            'mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t px-4 py-2.5 sm:px-5 sm:py-3',
            parliamentVoteCardDividerClassName,
          )}
        >
          <span className="text-sm leading-5 text-parliament-muted">
            {moment}
          </span>
          {/* On a bill page the edge's ROLE is the sharper fact and takes the
              slot. Off it there is no bill-relative role, so the kind fills the
              same space — and it is the only thing that places a division whose
              source printed no subject. */}
          {billContext ? (
            <BillVoteRoleBadge
              chamber={vote.chamber}
              linkRole={billContext.linkRole}
              outcome={vote.outcome}
              voteSubject={vote.voteSubject}
            />
          ) : (
            <VoteKindChip kind={vote.kind} />
          )}
        </div>
      </div>
    </Link>
  )
}
