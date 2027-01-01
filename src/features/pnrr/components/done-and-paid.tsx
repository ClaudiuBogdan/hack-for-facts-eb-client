import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { getPaidMonth } from '../lib/comparison-texts'
import { formatPnrrPercentage } from '../lib/formatting'

/** The scale goes past 100%, so that more than all of the money shows as more. */
const SCALE_END = 140

type DoneAndPaid = {
  readonly done: number | null
  readonly paid: number | null
}

/**
 * The page's one picture: what is done (dark) above what is paid (blue), on
 * one scale with a line at 100%. A percentage nobody published is a dashed
 * bar, never an empty one. It is silent: the text beside it says the same.
 */
export function DoneAndPaidBars({ done, paid, className }: DoneAndPaid & { readonly className?: string }) {
  return (
    <span aria-hidden className={cn('relative block h-6 w-full', className)}>
      <Bar value={done} className="top-0" fill="bg-[var(--pnrr-fg)]" />
      <Bar value={paid} className="bottom-0" fill="bg-[var(--pnrr-blue)]" />
      <span className="absolute -bottom-1 -top-1 w-0.5 bg-[var(--pnrr-fg)]" style={{ left: scaled(100) }} />
    </span>
  )
}

const scaled = (value: number) => `${(Math.min(value, SCALE_END) / SCALE_END) * 100}%`

function Bar({ value, className, fill }: { readonly value: number | null; readonly className: string; readonly fill: string }) {
  if (value === null) {
    return <span className={cn('absolute left-0 h-2.5 border border-dashed border-[var(--pnrr-muted)]', className)} style={{ width: scaled(100) }} />
  }
  return (
    <>
      <span className={cn('absolute left-0 h-2.5 bg-[var(--pnrr-track)]', className)} style={{ width: scaled(100) }} />
      {value > 0 && <span className={cn('absolute left-0 h-2.5 min-w-0.5', fill, className)} style={{ width: scaled(value) }} />}
    </>
  )
}

/** What the two bars mean, and the two different dates they stand for. */
export function DoneAndPaidKey({ listDate, className }: { readonly listDate: string; readonly className?: string }) {
  const paidMonth = getPaidMonth()
  return (
    <p className={cn('flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[var(--pnrr-fg)]', className)}>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="h-2.5 w-5 shrink-0 bg-[var(--pnrr-fg)]" />
        {t`Done: technical progress, in the list of ${listDate}`}
      </span>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="h-2.5 w-5 shrink-0 bg-[var(--pnrr-blue)]" />
        {t`Paid: financial progress, end of ${paidMonth}`}
      </span>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="h-4 w-0.5 shrink-0 bg-[var(--pnrr-fg)]" />
        100%
      </span>
    </p>
  )
}

/** The two percentages under the bars; a screen reader hears one full sentence for each, with its date. */
export function DoneAndPaidText({ done, paid, className }: DoneAndPaid & { readonly className?: string }) {
  const paidMonth = getPaidMonth()
  const donePercent = done === null ? null : formatPnrrPercentage(done)
  const paidPercent = paid === null ? null : formatPnrrPercentage(paid)
  const doneSentence = donePercent ? t`Done ${donePercent}.` : t`Technical percentage not published.`
  const paidSentence = paidPercent ? t`Paid ${paidPercent} at the end of ${paidMonth}.` : t`Financial percentage not published.`

  return (
    <p className={cn('text-sm', className)}>
      <span className="sr-only">{`${doneSentence} ${paidSentence}`}</span>
      <span aria-hidden className="flex flex-wrap gap-x-4">
        <Percentage value={donePercent} word={t`done`} missing={t`technical percentage not published`} />
        <Percentage value={paidPercent} word={t`paid`} missing={t`financial percentage not published`} />
      </span>
    </p>
  )
}

function Percentage({ value, word, missing }: { readonly value: string | null; readonly word: string; readonly missing: string }) {
  if (value === null) return <span className="text-[var(--pnrr-muted)]">{missing}</span>
  return (
    <span>
      <span className="font-black">{value}</span> {word}
    </span>
  )
}
