import { Link } from '@tanstack/react-router'
import { LEGACY_RECORD_PAGES_HIDDEN } from '../../lib/legacy-pages'
import { t } from '@lingui/core/macro'
import type { LinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { dayText, moneyText } from '../../lib/home-format'
import type { RecentRecord } from '../../lib/home-model'

/**
 * A firm's page's largest direct purchases, in the buyer page's row rhythm.
 */

const LIST = 'divide-y divide-border/70 border-y border-border/70'
const ROW = 'group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-1'
const ROW_LINK = 'transition-colors hover:bg-muted/40 focus-visible:bg-muted/40'

/**
 * The largest records, one per row, the whole row the record's link: what was
 * bought, from whom, and — for a contract won in a consortium — with whom. The
 * firm itself is never named: the page is its.
 */
export function RecordList({
  records,
  cui,
  fallbackTitle,
  language,
  className,
}: {
  readonly records: readonly RecentRecord[]
  readonly cui: string
  /** What a record with no title is called: its category. */
  readonly fallbackTitle: (record: RecentRecord) => string | null
  /** The page's language, for the direct purchases' links. */
  readonly language?: LinkLanguage
  readonly className?: string
}) {
  return (
    <ol className={cn(LIST, className)}>
      {records.map((record) => {
        const partners = record.winners.filter((winner) => winner.cui !== cui && !winner.withheld).map((winner) => winner.name)
        const title = record.title ?? fallbackTitle(record) ?? t`Fără titlu publicat`
        const body = (
          <>
            <span className="min-w-0">
              <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">{title}</span>
              <span className="mt-1 block truncate text-xs text-muted-foreground">
                <span className="sr-only">{t`Cumpărător:`} </span>
                {record.buyer.name}
              </span>
              {partners.length > 0 ? <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t`cu ${partners.join(', ')}`}</span> : null}
            </span>
            <span className="text-right">
              <span className="block whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">{moneyText(record.value)}</span>
              <span className="mt-0.5 block whitespace-nowrap text-xs text-muted-foreground">{record.date ? dayText(record.date) : ''}</span>
            </span>
          </>
        )
        return (
          <li key={`${record.grain}:${record.id}`}>
            {record.grain === 'contract' && LEGACY_RECORD_PAGES_HIDDEN ? (
              // PROC-001: a contract's page is hidden for now (`legacy-pages.ts`); its row stays, unlinked.
              <div className={cn(ROW, 'py-3')}>{body}</div>
            ) : record.grain === 'contract' ? (
              <Link to="/procurement/contracts/$id" params={{ id: record.id }} className={cn(ROW, ROW_LINK, 'py-3')}>
                {body}
              </Link>
            ) : (
              <Link to="/procurement/direct-acquisitions/$id" params={{ id: record.id }} search={language} className={cn(ROW, ROW_LINK, 'py-3')}>
                {body}
              </Link>
            )}
          </li>
        )
      })}
    </ol>
  )
}
