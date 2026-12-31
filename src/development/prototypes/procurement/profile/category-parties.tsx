import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { hubNumberLocale } from '@/features/private-companies/lib/hub-format'
import { MarkTip, TipLines } from '@/features/procurement/components/profile/mark-tip'
import { directPurchasesCount, moneyText, percentText } from '@/features/procurement/lib/home-format'
import { cn } from '@/lib/utils'
import type { CategoryParties, ProfileSide } from './reads'

/**
 * What was bought and by whom or from whom, in one drawing: a bar per
 * category, as long as its money, cut into its three largest parties and
 * everyone else. The parties are named under it with their part of it.
 */

const TONES = ['bg-primary', 'bg-primary/70', 'bg-primary/45'] as const

export function CategoryPartiesRows({ side, rows, year, className }: { readonly side: ProfileSide; readonly rows: readonly CategoryParties[]; readonly year: number | null; readonly className?: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value))
  const english = hubNumberLocale().startsWith('en')
  return (
    <ol className={cn('divide-y divide-border/70 border-y border-border/70', className)}>
      {rows.map((row) => {
        const parties = row.parties ?? []
        const rest = Math.max(0, row.value - parties.reduce((sum, party) => sum + party.value, 0))
        // Who has it is not known: the category stands whole, and nothing is said of its parties.
        const known = row.parties !== null
        return (
          <li key={row.division} className="py-4">
            <div className="flex items-baseline justify-between gap-4">
              <p className="min-w-0 text-sm font-medium text-foreground">
                {english ? row.name.en : (row.name.ro ?? row.name.en)} <span className="whitespace-nowrap text-xs font-normal tabular-nums text-muted-foreground">{directPurchasesCount(row.count)}</span>
              </p>
              <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">{moneyText(row.value)}</p>
            </div>
            <div className="mt-2 flex h-3.5 gap-px" aria-hidden="true" style={{ width: `${Math.max((row.value / max) * 100, 1.5)}%` }}>
              {parties.map((party, index) => (
                <MarkTip key={party.key} tip={<TipLines value={moneyText(party.value)} label={party.name} />}>
                  <span className={cn('h-full min-w-0.5 hover:opacity-80', TONES[index])} style={{ width: `${(party.value / row.value) * 100}%` }} />
                </MarkTip>
              ))}
              {rest > 0 ? (
                <MarkTip tip={<TipLines value={moneyText(rest)} label={!known ? t`toată categoria` : side === 'institution' ? t`ceilalți furnizori` : t`celelalte instituții`} />}>
                  <span className={cn('h-full min-w-0.5', known ? 'bg-primary/15' : 'bg-primary/40')} style={{ width: `${(rest / row.value) * 100}%` }} />
                </MarkTip>
              ) : null}
            </div>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {parties.map((party, index) => (
                <span key={party.key} className="inline-flex min-w-0 items-center gap-1.5">
                  <span className={cn('size-2 shrink-0 rounded-[1px]', TONES[index])} aria-hidden="true" />
                  {party.code ? (
                    <Link to={side === 'institution' ? '/procurement/suppliers/$cui' : '/procurement/institutions/$cui'} params={{ cui: party.code }} search={year === null ? {} : { year }} preload={false} className="max-w-64 truncate text-foreground underline-offset-4 hover:underline">
                      {party.name}
                    </Link>
                  ) : (
                    <span className="max-w-64 truncate">{party.name}</span>
                  )}
                  <span className="tabular-nums">{percentText(party.value / row.value, 0)}</span>
                </span>
              ))}
              {known && rest / row.value >= 0.005 ? (
                <span className="tabular-nums">
                  {side === 'institution' ? <Trans>ceilalți {percentText(rest / row.value, 0)}</Trans> : <Trans>celelalte {percentText(rest / row.value, 0)}</Trans>}
                </span>
              ) : null}
            </p>
          </li>
        )
      })}
    </ol>
  )
}
