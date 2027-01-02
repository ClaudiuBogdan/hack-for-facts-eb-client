import { forwardRef } from 'react'
import { useLingui } from '@lingui/react'
import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import type { LegalTimelineEntry } from '@/schemas/legal'
import { keepLanguage } from '@/lib/keep-language'
import { cn } from '@/lib/utils'
import { dayOfChange } from '../lib/act-changes-since'
import { formatLegalDate } from '../lib/legal-format'
import { ACT_LINK, ACT_RECORD_LINE } from './reader/act-page-grid'

type Props = {
  readonly entry: LegalTimelineEntry
  /** The entry's words lead to the act that made the change, where the data names it. */
  readonly linked?: boolean
  /** Beyond what the page shows for now: printed all the same. */
  readonly onPaperOnly?: boolean
}

/** One recorded event of an act: its day, the words served, and whose record it is. With a `ref` it can take the focus. */
export const ActTimelineLine = forwardRef<HTMLLIElement, Props>(function ActTimelineLine({ entry, linked = false, onPaperOnly = false }, ref) {
  const { i18n } = useLingui()
  const day = dayOfChange(entry)
  return (
    <li ref={ref} tabIndex={ref === null ? undefined : -1} className={cn(ACT_RECORD_LINE, onPaperOnly && 'hidden print:grid')}>
      <span className="tabular-nums text-muted-foreground">{day !== null ? formatLegalDate(day, i18n.locale) : t`fără dată`}</span>
      <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0">
          {linked && entry.relatedActId !== null ? (
            <Link to="/legislation/acts/$actId" params={{ actId: entry.relatedActId }} search={keepLanguage as never} className={ACT_LINK}>
              {entry.label}
            </Link>
          ) : (
            entry.label
          )}
        </span>
        {entry.eventSource ? (
          <span className="shrink-0 text-xs text-muted-foreground">{entry.eventSource === 'monitorul-oficial' ? t`Monitorul Oficial` : t`Portal`}</span>
        ) : null}
      </span>
    </li>
  )
})
