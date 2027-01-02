import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import type { ParliamentVoteBillLink, VoteChamber, VoteOutcome } from '@/schemas/parliament'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { billsOfVote } from '../lib/vote-bill-links'
import { BillVoteRoleBadge } from './bill-vote-role-badge'

/**
 * WHICH BILL(S) THIS DIVISION BELONGED TO, and what it did to them.
 *
 * What stood here before was a single unnamed link reading "Vezi proiectul de
 * lege", built from the vote's scalar `billKey`. Two things were wrong with it:
 * it named nothing (the reader had to click to learn which bill), and 1,502
 * divisions link to TWO records, of which that column shows one. Nearly always
 * they are one bill, the Chamber's record and the Senate's: `billsOfVote`.
 *
 * The verdict comes from the edge's role composed with this division's outcome —
 * the badge owns that rule, and it is the same badge the bill page uses, so the
 * two surfaces cannot end up saying different things about the same vote.
 */
export function VoteRelatedBillsCard({
  links,
  chamber,
  outcome,
  voteSubject,
}: {
  readonly links: readonly ParliamentVoteBillLink[]
  /** The chamber that voted: its record stands for a bill held as two. */
  readonly chamber: VoteChamber
  readonly outcome: VoteOutcome
  readonly voteSubject?: string
}) {
  const bills = billsOfVote(links, chamber, voteSubject)
  if (bills.length === 0) return null

  return (
    <div className="mb-6 border border-parliament-border bg-parliament-card px-5 py-4">
      <p className="text-sm text-parliament-muted">
        {bills.length > 1
          ? t`Vot asociat mai multor proiecte de lege`
          : t`Vot asociat proiectului de lege`}
      </p>
      <ul className="mt-2 space-y-3">
        {bills.map((link) => (
          <li
            key={link.billId}
            className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2"
          >
            <div className="min-w-0 flex-1">
              <Link
                to="/parlament/proiecte/$billId"
                search={parliamentSiteKeys as never}
                params={{ billId: link.billId }}
                className="text-base font-bold text-parliament-link underline underline-offset-2 hover:text-parliament-link/80"
              >
                {/* The chamber's own reference leads when there is one; it is
                    short and citable. The title is the fallback, and "Vezi
                    proiectul de lege" only when the server resolved no bill row
                    behind the key — never as the default label. */}
                {link.billNumber ?? link.billTitle ?? t`Vezi proiectul de lege`}
              </Link>
              {link.billNumber && link.billTitle ? (
                <p className="mt-1 text-sm leading-5 text-parliament-muted">
                  {link.billTitle}
                </p>
              ) : null}
            </div>
            {/* No chamber: the breadcrumb and the hero both already name it. */}
            {link.role ? (
              <BillVoteRoleBadge
                linkRole={link.role}
                outcome={outcome}
                voteSubject={voteSubject}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
