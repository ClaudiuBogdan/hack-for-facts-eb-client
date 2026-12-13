import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import type { ParliamentBillDetail } from '@/schemas/parliament'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import {
  getFinalBillVoteVerdict,
  isFinalBillVote,
} from '../api/graphql/parliament-mappers'
import { formatVoteDayLong, getChamberLabel } from '../lib/formatting'
import { ParliamentCardChevron } from './parliament-card-chevron'

/** Law + headline-vote summary (the key result), above whichever view is chosen. */
export function BillOutcomeSummary({
  bill,
}: {
  readonly bill: ParliamentBillDetail
}) {
  // Prefer a vote the SOURCE marks as final (`bill_vote_links.role`); otherwise
  // fall back to the most recent related vote and LABEL IT AS SUCH. Calling the
  // newest vote "Vot final" was a claim the data never made — an amendment or a
  // procedural division is routinely the latest one.
  const roleFinalVote = bill.relatedVotes.find(isFinalBillVote)
  const headlineVote = roleFinalVote ?? bill.relatedVotes[0]
  if (!bill.lawMilestone && !headlineVote) return null

  // A Romanian bill is voted finally in EACH chamber, so a bare "Vot final"
  // reads as "the procedure is over" — on PL-x 518/2026 it sat above a hero
  // saying "la comisii", because what had ended was the SENATE's reading and the
  // Chamber's had just begun. Naming the chamber and the verdict says what the
  // role actually claims. Both come from hard fields (the linked edge's role and
  // the vote's own chamber), never from the division tally.
  // The whole vote object: role, outcome AND subject. The subject is what keeps
  // a "Respingerea nu a trecut" from riding on a role nothing corroborates.
  const verdict = roleFinalVote
    ? getFinalBillVoteVerdict(roleFinalVote)
    : undefined
  const voteLabel = roleFinalVote
    ? t`Vot final în ${getChamberLabel(roleFinalVote.chamber)}`
    : t`Cel mai recent vot asociat`
  // A vote the API serves no date for prints none (never a stand-in day).
  const voteDay = headlineVote?.heldAt ? formatVoteDayLong(headlineVote.heldAt) : ''
  // Only the provable readings get a word. A motion that carried on the counts
  // is NOT thereby adopted in law — an organic law needs an absolute majority
  // the tally does not encode — so the date stands alone and the tally below
  // says what it actually says. See `getFinalBillVoteVerdict`.
  const voteLine =
    verdict === 'respins'
      ? ['Respins', voteDay].filter(Boolean).join(' · ')
      : verdict === 'rejection_failed'
        ? ['Respingerea nu a trecut', voteDay].filter(Boolean).join(' · ')
        : voteDay

  // The other half of the confusion: a final vote is not necessarily the last
  // thing that happened. Proven from EVENT DATES alone — a step dated after the
  // vote — so it never asserts which chamber acted next, only that the timeline
  // right below carries more.
  const continuedAfterVote =
    roleFinalVote !== undefined &&
    roleFinalVote.heldAt !== null &&
    bill.timeline.some(
      (step) =>
        step.date !== undefined &&
        step.date.slice(0, 10) > (roleFinalVote.heldAt ?? '').slice(0, 10),
    )

  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        {bill.lawMilestone ? (
          <div className="border-2 border-parliament-success bg-parliament-success/5 p-4">
            <p className="text-xs font-black uppercase tracking-wide text-parliament-success">
              Promulgată ca lege
            </p>
            <p className="mt-1 text-lg font-black text-parliament-fg">
              {bill.lawMilestone.actTitle ??
                `Legea nr. ${bill.lawMilestone.lawNumber}/${bill.lawMilestone.lawYear ?? ''}`}
            </p>
          </div>
        ) : null}
        {headlineVote ? (
          <Link
            to="/parlament/voturi/$chamber/$voteId"
            search={parliamentSiteKeys as never}
            params={{
              chamber: headlineVote.chamber,
              voteId: headlineVote.voteId,
            }}
            className="group flex items-start justify-between gap-3 border-2 border-parliament-link bg-parliament-link/5 p-4 transition-colors hover:bg-parliament-link/15"
          >
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-wide text-parliament-link">
                {voteLabel}
              </p>
              <p className="mt-1 truncate text-base font-bold text-parliament-fg">
                {voteLine}
              </p>
            </div>
            <ParliamentCardChevron className="mt-1 shrink-0" />
          </Link>
        ) : null}
      </div>
      {continuedAfterVote ? (
        <p className="max-w-4xl text-sm leading-6 text-parliament-muted">
          Procedura a continuat după acest vot — vezi etapele de mai jos.
        </p>
      ) : null}
    </div>
  )
}
