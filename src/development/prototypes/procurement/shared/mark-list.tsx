import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { moneyText } from '@/features/procurement/lib/home-format'
import { cn } from '@/lib/utils'
import { drawable, markTitle, type AwardMark } from './award-rows'

/**
 * The contracts of `YearMarks` as a ranking, largest first: the first few, the
 * page's own contract after them, and all of them on demand. The chart's marks
 * are out of the keyboard's way, so every one of them has its link here.
 */

export interface PlacedMark {
  readonly place: number
  readonly mark: AwardMark & { readonly amount: number }
  /** Places are left out before this one. */
  readonly gap: boolean
}

export function shortRanking(marks: readonly AwardMark[], currentId: string | null, size: number): readonly PlacedMark[] {
  const placed = placedMarks(marks)
  const own = placed.find(({ mark }) => mark.id === currentId)
  const top = placed.slice(0, size)
  return own && own.place > size ? [...top, { ...own, gap: own.place > size + 1 }] : top
}

export const placedMarks = (marks: readonly AwardMark[]): readonly PlacedMark[] =>
  [...drawable(marks)].sort((a, b) => b.amount - a.amount).map((mark, index) => ({ place: index + 1, mark, gap: false }))

export function MarkList({ marks, currentId = null, size = 5, className }: { readonly marks: readonly AwardMark[]; readonly currentId?: string | null; readonly size?: number; readonly className?: string }) {
  const [all, setAll] = useState(false)
  const placed = placedMarks(marks)
  const shown = all ? placed : shortRanking(marks, currentId, size)
  return (
    <div className={className}>
      {shown.length > 0 ? (
        <ol className="divide-y divide-border/70 border-y border-border/70">
          {shown.map(({ place, mark, gap }) => (
            <li key={mark.id} className={cn(gap && 'border-t-4 border-double')}>
              <MarkRow mark={mark} place={place} current={mark.id === currentId} />
            </li>
          ))}
        </ol>
      ) : null}
      {placed.length > size ? (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={SHOW_MORE_CLASS}>
          {all ? <Trans>Arată mai puține</Trans> : <Trans>Arată toate cele {placed.length} din desen</Trans>}
        </button>
      ) : null}
    </div>
  )
}

function MarkRow({ mark, place, current }: { readonly mark: PlacedMark['mark']; readonly place: number; readonly current: boolean }) {
  const grid = 'grid grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-x-2 py-2.5'
  const body = (
    <>
      <span className="pt-0.5 text-sm tabular-nums text-muted-foreground">{place}</span>
      <span className="min-w-0">
        <span className={cn('line-clamp-2 text-sm leading-snug text-foreground', current && 'font-semibold')}>{markTitle(mark) ?? t`Fără titlu în SEAP`}</span>
        {current ? (
          <span className="mt-0.5 block text-xs text-primary">
            <Trans>acest contract</Trans>
          </span>
        ) : null}
      </span>
      <span className={cn('whitespace-nowrap pt-0.5 text-right text-sm tabular-nums text-foreground', current && 'font-semibold')}>{moneyText(mark.amount)}</span>
    </>
  )
  return current ? (
    <div className={cn(grid, 'bg-primary/5')} aria-current="page">
      {body}
    </div>
  ) : (
    <Link to="/procurement/contract-awards/$id" params={{ id: mark.id }} className={cn(grid, 'transition-colors hover:bg-muted/60')}>
      {body}
    </Link>
  )
}
