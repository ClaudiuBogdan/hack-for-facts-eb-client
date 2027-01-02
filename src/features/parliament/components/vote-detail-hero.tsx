import { t } from '@lingui/core/macro'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import type { ParliamentVoteDetail } from '@/schemas/parliament'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { formatVoteMoment, getAdoptionSentence, getRecordTitle, getVoteOutcomeSentence, printedCount } from '../lib/formatting'
import { cn } from '@/lib/utils'
import {
  getVoteDetailHeroColor,
  voteDetailHeroStickyClassName,
  voteDetailPageContainerClassName,
} from '../lib/vote-detail-theme'
import { VoteKindChip } from './vote-kind-chip'

type Props = {
  readonly detail: ParliamentVoteDetail
}

/** UK Parliament division hero — title, meta, tallies */
export function VoteDetailHero({ detail }: Props) {
  const heroColor = getVoteDetailHeroColor(detail.chamber)
  const locale = useParliamentLocale()

  return (
    <section
      className={cn(voteDetailHeroStickyClassName, 'py-8 text-white')}
      style={{ backgroundColor: heroColor }}
    >
      <div
        className={cn(
          voteDetailPageContainerClassName,
          'grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start',
        )}
      >
        <div>
          {detail.kind ? (
            <VoteKindChip kind={detail.kind} tone="inverse" className="mb-3 inline-block" />
          ) : null}
          <h1 tabIndex={-1} className="text-balance text-2xl font-bold leading-tight sm:text-3xl lg:text-[2rem] focus:outline-none">
            {getRecordTitle(detail)}
          </h1>
          {/* WHAT WAS ON THE FLOOR, in the chamber's own words. Without it the
              page for a bill-linked division shows only the BILL's title — the
              same heading every other division of that bill also carries — and
              the reader cannot tell which vote they are looking at. */}
          {detail.voteSubject ? (
            <p className="mt-2 text-lg font-semibold leading-snug text-white/95">
              {detail.voteSubject}
            </p>
          ) : null}
          <p className="mt-3 text-base text-white/90">
            {formatVoteMoment(detail, locale)}
          </p>
        </div>

        <div className="min-w-[14rem]">
          <div className="grid grid-cols-2 gap-6">
            <div>
              <div className="flex items-center gap-2">
                <ThumbsUp className="h-8 w-8 shrink-0" strokeWidth={2.25} aria-hidden />
                <span className="text-4xl font-bold tabular-nums">{printedCount(detail.tally.pentru, detail.tallyMissing)}</span>
              </div>
              <p className="mt-1 text-sm text-white/90">{t`Pentru`}</p>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <ThumbsDown className="h-8 w-8 shrink-0" strokeWidth={2.25} aria-hidden />
                <span className="text-4xl font-bold tabular-nums">{printedCount(detail.tally.impotriva, detail.tallyMissing)}</span>
              </div>
              <p className="mt-1 text-sm text-white/90">{t`Împotrivă`}</p>
            </div>
          </div>
          {/* What a chamber's record says the vote decided; else what the counts say (`outcomeLabel` is the mapper's Romanian copy of those words). */}
          {detail.adoptionRecord ? (
            // As wide as the sentence of the counts, so that nothing beside it moves.
            <p className="mt-4 text-balance text-sm italic text-white/90 lg:max-w-[19rem]">{getAdoptionSentence(detail.chamber, detail.adoptionRecord)}</p>
          ) : (
            <p className="mt-4 text-sm italic text-white/90">{getVoteOutcomeSentence(detail.outcome)}</p>
          )}
        </div>
      </div>
    </section>
  )
}
