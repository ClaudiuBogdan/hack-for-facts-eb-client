import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import type { VoteChamber, VoteOutcome } from '@/schemas/parliament'
import {
  getFinalBillVoteVerdict,
} from '../api/graphql/parliament-mappers'
import {
  BILL_VOTE_ROLE_NEUTRAL_BADGE_CLASS_NAME,
  BILL_VOTE_VERDICT_BADGE_CLASS_NAMES,
} from '../lib/bill-detail-theme'
import { getBillVoteVerdictLabel } from '../lib/bill-labels'
import { roleContradictsSubject } from '../lib/final-vote-record'
import { getVoteChamberLabel } from '../lib/formatting'

/**
 * What a bill↔vote edge was FOR, in the bill's own procedure.
 *
 * Open vocabulary on purpose — `bill_vote_links.role` is a server-side string
 * and the platform adds kinds as it resolves more edges. An unrecognised role
 * costs a missing chip, never a wrong label: the reader sees the chamber and the
 * tally, which are always true, instead of a guess at what the vote was about.
 */
const VOTE_ROLE_LABEL: Readonly<Record<string, MessageDescriptor>> = {
  final_adoption: msg`Vot final`,
  final_rejection: msg`Vot final`,
  amendment: msg`Amendament`,
  procedural: msg`Vot procedural`,
}

/*
 * What the chip says for each composed verdict (`getBillVoteVerdictLabel`) — NEGATIVE READINGS ONLY.
 *
 * There is no „Adoptat" there and that is deliberate: a motion that carried on
 * the counts is not thereby adopted in law (cdep:33731 carried 164–60 and the
 * official page says the qualified majority was not reached). Where a motion
 * carried, the chip names the motion and stops.
 *
 * `rejection_failed` is spelled out rather than collapsed into a colour: the
 * chamber declined to throw the bill out, so neither „Adoptat" nor „Respins" is
 * true, and the tally beside it (58–206 on cdep:18797) reads as a rejection
 * unless the card says otherwise.
 */

type Props = {
  /**
   * Omitted where the surface already states it — the vote-detail page names the
   * chamber in its breadcrumb AND its hero. Never pass a placeholder: half this
   * badge's purpose is that a Romanian bill gets a final vote in EACH chamber,
   * so a wrong chamber is worse than none.
   */
  readonly chamber?: VoteChamber
  readonly linkRole?: string
  /**
   * Whether the motion CARRIED. Required for the verdict: the role names what
   * was on the floor, not what happened to it.
   */
  readonly outcome: VoteOutcome
  /** The division's own subject — used to refuse a contradicted verdict. */
  readonly voteSubject?: string
}

/**
 * The one line that says WHICH VOTE THIS IS — chamber, kind, and (for a final
 * vote) what it decided.
 *
 * Without it a bill's divisions are indistinguishable: every related vote
 * carries the BILL's title, so PL-x 16828 showed two identical cards, both
 * green, one a 2019 procedural division in the Chamber and the other the
 * Senate's 2026 rejection — 101 votes cast FOR throwing the bill out, drawn in
 * the same green as an adoption.
 *
 * The verdict comes from the ROLE and never from the tally; see
 * `getFinalBillVoteVerdict` for why the tally answers a different question.
 */
export function BillVoteRoleBadge({
  chamber,
  linkRole,
  outcome,
  voteSubject,
}: Props) {
  // A contradicted role states nothing: keep the chamber, drop the claim.
  const contradicted = roleContradictsSubject(linkRole, voteSubject)
  const roleMessage = contradicted
    ? undefined
    : linkRole
      ? VOTE_ROLE_LABEL[linkRole]
      : undefined
  const roleLabel = roleMessage ? i18n._(roleMessage) : undefined
  const verdict = contradicted
    ? undefined
    : getFinalBillVoteVerdict({ linkRole, outcome, voteSubject })
  const chipClassName = verdict
    ? BILL_VOTE_VERDICT_BADGE_CLASS_NAMES[verdict]
    : BILL_VOTE_ROLE_NEUTRAL_BADGE_CLASS_NAME

  return (
    // Chamber first, chip last: the badge sits flush at the card footer's right
    // edge, so the coloured verdict lands on the edge rather than inside it.
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {chamber ? (
        <span className="text-xs font-semibold uppercase tracking-wide text-parliament-muted">
          {getVoteChamberLabel(chamber)}
        </span>
      ) : null}
      {roleLabel ? (
        <span
          className={cn(
            'border-2 px-1.5 py-0.5 text-xs font-black uppercase leading-none tracking-wide',
            chipClassName,
          )}
        >
          {verdict ? `${roleLabel} · ${getBillVoteVerdictLabel(verdict)}` : roleLabel}
        </span>
      ) : null}
    </div>
  )
}

/**
 * What a „Pentru" MEANT — but only when the ballot direction and the bill's fate
 * disagree, which is the one case a reader cannot resolve from the numbers.
 *
 * PL-x 16828 is the worked example: the Senate's final vote was 101 for, 1
 * against, and the bill was REJECTED. Both is not a contradiction — the motion
 * on the floor was the committees' report, and both committees had filed
 * NEGATIV six days earlier (senat.ro, 23 June 2026), so a „Pentru" was a vote to
 * throw the bill out. Without this line the card reads as 101 deputies backing a
 * bill that the same card calls rejected.
 *
 * A final rejection can also arrive the other way — the chamber votes on the
 * BILL and the bill loses — and then the numbers already say it (pentru <
 * împotrivă). Nothing is printed there, nor when a vote carried a bill it
 * adopted: an explanation of the obvious is noise.
 */
// The note is the badge's own vocabulary; a separate module would split one
// fact in two.
// eslint-disable-next-line react-refresh/only-export-components
export function getVoteTallySubjectNote(
  linkRole: string | undefined,
  outcome: VoteOutcome,
  voteSubject?: string,
): string | undefined {
  if (roleContradictsSubject(linkRole, voteSubject)) return undefined
  // Keyed on the MOTION, not the composed verdict. A failed adoption also ends
  // in „Respins", but there a „Pentru" was a vote FOR the bill exactly as the
  // reader assumes — nothing needs rescuing, and printing this line over it
  // would invert the meaning it exists to protect.
  if (linkRole === 'final_rejection' && outcome === 'adoptat') {
    return i18n._(msg`„Pentru” = pentru respingerea proiectului`)
  }
  return undefined
}
