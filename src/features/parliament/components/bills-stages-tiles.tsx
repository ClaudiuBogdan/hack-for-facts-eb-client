import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { Check, CircleDashed, CircleHelp, Minus, Undo2, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BillStatus } from '../api/graphql/parliament-bills-list-queries'
import type { ParliamentBillStatusCounts } from '../api/parliament-bills-list-api'
import { STAGE_LABEL, STAGE_MEANING } from '../lib/bills-list-labels'
import { BILL_STAGES, STAGE_STATUS, type BillStage, type BillsPatch } from '../lib/bills-list-question'
import { useBillsCountFormat } from './bills-stages-format'

/**
 * A stage as a neutral mark beside its plain name (owner, 9 Dec 2026: green and red mean only how a vote went). Each
 * stage has its own shape, none of them the chamber marks' square and disc: a dashed ring for a bill still in
 * procedure, a tick for a law, a cross for a rejection, a turn back for a withdrawal, a dash for a lapsed procedure.
 */
const STATUS_ICON: Readonly<Record<BillStatus, LucideIcon>> = {
  in_progress: CircleDashed,
  promulgated: Check,
  rejected: X,
  withdrawn: Undo2,
  lapsed: Minus,
  unknown: CircleHelp,
}

export function BillStatusMark({ status, className }: { readonly status: BillStatus; readonly className?: string }) {
  const Icon = STATUS_ICON[status]
  return <Icon aria-hidden="true" strokeWidth={2.5} className={cn('size-3.5 shrink-0 text-foreground/70', className)} data-status={status} />
}

const PRESSED = 'border-primary bg-primary/5'

/**
 * The stages as six tiles with their exact counts (`parliamentBillStatusCounts`): the page's summary and its first
 * filter at once. The counts follow the search and the other filters, never the stage itself, so every tile keeps its
 * number. A count still read is a pulse; a count that failed is a dash, never a zero, with a retry under the tiles.
 */
export function BillsStageTiles({
  stage,
  counts,
  pending,
  failed,
  onChange,
  onRetry,
  className,
}: {
  readonly stage: BillStage | undefined
  readonly counts: ParliamentBillStatusCounts | null | undefined
  readonly pending: boolean
  readonly failed: boolean
  readonly onChange: (patch: BillsPatch) => void
  readonly onRetry: () => void
  readonly className?: string
}) {
  const { i18n } = useLingui()
  const { formatCount } = useBillsCountFormat()
  const options: readonly (BillStage | undefined)[] = [undefined, ...BILL_STAGES]
  // `null`: the API answered without counts. Said like a failure (a dash), with no retry: asking again changes nothing.
  const missing = failed || counts === null
  return (
    <div className={className}>
      <div role="group" aria-label={t`Stadiu`} className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
        {options.map((option) => {
          const pressed = stage === option
          const count = counts ? (option ? counts[STAGE_STATUS[option]] : counts.total) : undefined
          return (
            <button
              key={option ?? 'all'}
              type="button"
              aria-pressed={pressed}
              title={option ? `${i18n._(STAGE_LABEL[option])}: ${i18n._(STAGE_MEANING[option])}` : undefined}
              onClick={() => onChange({ stage: option })}
              className={cn(
                'flex min-h-11 items-center justify-between gap-1.5 border bg-background px-2 text-left text-sm transition-colors hover:bg-muted sm:px-2.5',
                pressed && PRESSED,
              )}
            >
              <span className={cn('flex min-w-0 items-center gap-1.5 sm:gap-2', pressed && 'font-semibold')}>
                {option ? <BillStatusMark status={STAGE_STATUS[option]} /> : null}
                <span className="truncate">{option ? i18n._(STAGE_LABEL[option]) : t`Toate`}</span>
              </span>
              <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                {count !== undefined ? (
                  formatCount(count)
                ) : missing || !pending ? (
                  <>
                    <span aria-hidden="true">—</span>
                    <span className="sr-only">{t`număr neîncărcat`}</span>
                  </>
                ) : (
                  <span aria-hidden="true" className="inline-block h-[0.8em] w-10 animate-pulse rounded-sm bg-muted align-middle" />
                )}
              </span>
            </button>
          )
        })}
      </div>
      {failed ? (
        <p role="alert" className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          {t`Numerele pe stadii nu s-au încărcat. Lista de mai jos nu este afectată.`}
          <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline sm:min-h-9">
            {t`Încearcă din nou`}
          </button>
        </p>
      ) : counts && counts.unknown > 0 ? (
        // The five stages cover every bill the projection has; a bill it has not reached is counted in "Toate" only.
        <p className="mt-2 text-xs text-muted-foreground">{t`${formatCount(counts.unknown)} fără stadiu în date, numărate doar la „Toate”.`}</p>
      ) : null}
    </div>
  )
}
