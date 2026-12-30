import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { dayText, moneyText } from '../../lib/home-format'
import type { RecentRecord } from '../../lib/home-model'
import { tidyPurchaseTitle, type ProfileSide } from '../../lib/notice-groups'

/**
 * Direct purchases one per row, the whole row the purchase's link: what was bought, by its category's words without the
 * code, the other side's name, the value and the day. The page's own side is never named: the page is its. A supplier
 * the API does not name is said as what it is.
 */
export function LargestPurchases({
  side,
  records,
  withYear = false,
  className,
}: {
  /** Whose page it is: an institution's rows say the supplier, a firm's the institution. */
  readonly side: ProfileSide
  readonly records: readonly RecentRecord[]
  /** The day with its year, where the rows are of two. */
  readonly withYear?: boolean
  readonly className?: string
}) {
  const language = useLinkLanguage()
  return (
    <ol className={cn('divide-y divide-border/70 border-y border-border/70', className)}>
      {records.map(({ id, title, date, buyer, winners: [supplier], value }) => (
        <li key={id}>
          <Link
            to="/procurement/direct-acquisitions/$id"
            params={{ id }}
            search={language}
            className="group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-1 py-3 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40"
          >
            <span className="min-w-0">
              <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">
                {title ? tidyPurchaseTitle(title) : t`Fără titlu publicat`}
              </span>
              <span className="mt-1 block truncate text-xs text-muted-foreground">
                {side === 'firm' ? (
                  <>
                    <span className="sr-only">{t`Cumpărător:`} </span>
                    {buyer.name}
                  </>
                ) : supplier?.withheld ? (
                  t`Persoană fizică`
                ) : (
                  supplier?.name
                )}
              </span>
            </span>
            <span className="text-right">
              <span className="block whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">{moneyText(value)}</span>
              <span className="mt-0.5 block whitespace-nowrap text-xs text-muted-foreground">{date ? `${dayText(date)}${withYear ? ` ${date.slice(0, 4)}` : ''}` : ''}</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  )
}
