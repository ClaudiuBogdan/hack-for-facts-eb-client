import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import type { ValidityRead } from '../analytics/hooks/use-elections-analytics'
import type { ReferendumValidity } from '../analytics/lib/referendums'

const NOTE = 'text-sm text-muted-foreground'
const RETRY = 'ml-1 underline underline-offset-2 hover:text-foreground'

/** The validity as published, as a status mark: a small shape and plain text (owner, 26 November 2026). */
export function ValidityMark({ validity, state }: { readonly validity: ReferendumValidity | null; readonly state: ValidityRead }) {
  if (state.status === 'pending') return <span aria-hidden="true" className="inline-block h-4 w-32 animate-pulse bg-muted/50" />
  if (state.status === 'error') {
    return (
      <span className={NOTE}>
        {t`Validitatea nu a putut fi citită.`}
        <button type="button" className={RETRY} onClick={() => void state.refetch()}>
          {t`Reîncearcă`}
        </button>
      </span>
    )
  }
  if (!validity) return <span className={NOTE}>{t`validitatea nu e în date`}</span>
  const text = validity === 'valid_binding' ? t`valid, cu efect obligatoriu` : validity === 'valid_consultative' ? t`valid, consultativ` : t`nevalid: cvorum neatins`
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-foreground">
      <span aria-hidden="true" className={cn('size-2 shrink-0', validity === 'quorum_not_met' ? 'rotate-45 border border-foreground' : validity === 'valid_consultative' ? 'rounded-full border border-foreground' : 'rounded-full bg-foreground')} />
      {text}
    </span>
  )
}
