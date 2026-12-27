import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { keepLanguage } from '@/lib/keep-language'
import { cn } from '@/lib/utils'
import { COUNTY_SEATS } from '../lib/county-seats'

/**
 * The county seats, each a link to its page (`/alegeri/loc/<SIRUTA>`: who won there, at every election): a row as the
 * front door's „Toate alegerile" draws its own, the name of the row and then its links.
 */
export function CountySeatLinks({ className }: { readonly className?: string }) {
  return (
    <dl className={cn('grid grid-cols-1 gap-2 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6', className)} data-testid="alegeri-resedinte">
      <dt className="text-sm font-medium text-foreground sm:pt-1.5">
        {t`Reședințele de județ`}
        <span className="ml-2 font-normal tabular-nums text-muted-foreground">{COUNTY_SEATS.length}</span>
      </dt>
      <dd className="-mx-1.5 flex flex-wrap items-center gap-x-0.5 gap-y-0.5">
        {COUNTY_SEATS.map(({ siruta, name }) => (
          <Link
            key={siruta}
            to="/alegeri/loc/$siruta"
            params={{ siruta }}
            search={keepLanguage as never}
            className="inline-flex min-h-11 items-center rounded-sm px-1.5 text-sm text-foreground underline-offset-4 hover:bg-muted/60 hover:underline sm:min-h-8"
          >
            {name}
          </Link>
        ))}
      </dd>
    </dl>
  )
}
