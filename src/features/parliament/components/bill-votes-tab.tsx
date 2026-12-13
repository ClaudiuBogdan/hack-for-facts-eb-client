import { t } from '@lingui/core/macro'
import type { ParliamentBillDetail } from '@/schemas/parliament'
import { getParliamentVoteSummary } from '../api/parliament-api-sync'
import { VoteChamberVoteCard } from './vote-chamber-vote-card'

type Props = {
  readonly bill: ParliamentBillDetail
}

/** Voturi tab — related parliamentary divisions */
export function BillVotesTab({ bill }: Props) {
  if (bill.relatedVotes.length === 0) {
    return (
      <p className="text-base text-parliament-muted">
        {t`Nu există voturi asociate acestui proiect în datele curente.`}
      </p>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-parliament-fg sm:text-2xl">
          {t`Voturi asociate`}
        </h2>
        <p className="mt-2 text-base text-parliament-muted">
          {t`Divizările parlamentare legate de acest proiect de lege.`}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {bill.relatedVotes.map((vote) => {
          // The summary the record carries first: a server-rendered page never primes the browser cache.
          const summary = vote.summary ?? getParliamentVoteSummary(vote.chamber, vote.voteId)
          if (!summary) return null

          return (
            <VoteChamberVoteCard
              key={`${vote.chamber}-${vote.voteId}`}
              vote={summary}
              // Every card here carries the same (bill) title; the edge role and
              // the chamber are what tell them apart.
              billContext={{ linkRole: vote.linkRole }}
            />
          )
        })}
      </div>
    </div>
  )
}
