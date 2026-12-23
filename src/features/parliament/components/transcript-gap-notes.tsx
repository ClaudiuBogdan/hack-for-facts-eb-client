import { Trans } from '@lingui/react/macro'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { dayAndMonth, longDay } from '../lib/stenograme-dates'
import type { TranscriptGap } from '../lib/transcript-gap'

/**
 * Where a chamber's transcripts stop, over a list that would otherwise read as if it had not sat since (owner, 23 Dec
 * 2026). Both days are our data's; the reason is not ours to give.
 */
export function TranscriptGapNotes({ gaps, className }: { readonly gaps: readonly TranscriptGap[]; readonly className?: string }) {
  const locale = useParliamentLocale()
  return gaps.map(({ chamber, lastSitting, lastVote }) => {
    const sitting = <span className="font-medium text-foreground">{longDay(lastSitting, locale)}</span>
    const vote = lastVote.slice(0, 4) === lastSitting.slice(0, 4) ? dayAndMonth(lastVote, locale) : longDay(lastVote, locale)
    return (
      <p key={chamber} role="note" className={cn('flex items-start gap-2 text-sm leading-relaxed text-muted-foreground', className)} data-transcript-gap={chamber}>
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          {chamber === 'senat' ? (
            <Trans>
              Cea mai nouă stenogramă a Senatului pe care o avem este din {sitting}. Senatul a votat și după aceea, ultima dată pe {vote}.
            </Trans>
          ) : (
            <Trans>
              Cea mai nouă stenogramă a Camerei Deputaților pe care o avem este din {sitting}. Camera a votat și după aceea, ultima dată pe {vote}.
            </Trans>
          )}
        </span>
      </p>
    )
  })
}
