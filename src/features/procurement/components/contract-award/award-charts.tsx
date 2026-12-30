import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { MarkTip, TipLines } from '../profile/mark-tip'
import { CONTRACT_FILL, DIRECT_FILL } from '../supplier/supplier-parts'
import { frameworksCount } from '../../lib/buyer-text'
import { SEAP_WHOLE_YEAR } from '../../lib/direct-years'
import { contractsCount, moneyText } from '../../lib/home-format'
import { cn } from '@/lib/utils'
import { OFFERS_LAST, type OffersYear, type Pair } from '../../lib/contract-award-context'
import { offersCount } from '../../lib/contract-award-context-text'

/** A contract award's own drawings. A column of figures is a button that says them: to a pointer and a finger in a tooltip, to a keyboard and a screen reader in its name. */

const COLUMN_CLASS = 'group flex min-w-0 flex-1 flex-col rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** The offers a contract drew, one mark each, the chosen one solid; past twenty the number stands alone. */
export function OfferMarks({ offers, className }: { readonly offers: number; readonly className?: string }) {
  if (offers < 1 || offers > 20) return null
  return (
    <span className={cn('flex flex-wrap gap-1', className)} aria-hidden="true">
      {Array.from({ length: offers }, (_, index) => (
        <span key={index} className={cn('size-3.5 rounded-[2px] border border-primary', index === 0 && 'bg-primary')} />
      ))}
    </span>
  )
}

/** The institution's contracts of the year by the offers they drew; this contract's column solid. */
export function OffersColumns({
  offers,
  current,
  label,
  className,
}: {
  readonly offers: OffersYear
  readonly current: number | null
  readonly label: string
  readonly className?: string
}) {
  const max = Math.max(1, ...offers.columns.map((column) => column.contracts))
  const own = current === null ? null : Math.min(current, OFFERS_LAST)
  return (
    <figure className={className} aria-label={label}>
      <div className="flex gap-1.5">
        {offers.columns.map((column) => {
          const isOwn = column.offers === own
          const contracts = contractsCount(column.contracts)
          const drew = column.offers === OFFERS_LAST ? t`cu 10 oferte sau mai multe` : t`cu ${offersCount(column.offers)}`
          return (
            <MarkTip key={column.offers} tip={<TipLines value={contracts} label={drew} />}>
              <button type="button" aria-label={`${drew}: ${[contracts, isOwn ? t`acest contract` : null].filter(Boolean).join(', ')}`} className={COLUMN_CLASS}>
                <span className="flex h-36 w-full flex-col justify-end border-b border-foreground/20">
                  {column.contracts > 0 ? (
                    <span className={cn('mb-1 text-center text-xs tabular-nums', isOwn ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{column.contracts}</span>
                  ) : null}
                  <span className={cn('block w-full', isOwn ? 'bg-primary' : 'bg-primary/30 group-hover:bg-primary/50')} style={{ height: `${(column.contracts / max) * 80}%` }} />
                </span>
                <span className={cn('mt-1.5 text-center text-xs tabular-nums', isOwn ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                  {column.offers === OFFERS_LAST ? '10+' : column.offers}
                </span>
              </button>
            </MarkTip>
          )
        })}
      </div>
      <p className="mt-1 text-center text-xs text-muted-foreground" aria-hidden="true">
        <Trans>oferte primite</Trans>
      </p>
    </figure>
  )
}

/** The site's colours for the two populations, a lighter step of the contracts' own for framework agreements; dashed in a year SEAP's data does not hold whole. */
const PAIR_FILLS = {
  contracts: { whole: CONTRACT_FILL, part: 'border border-b-0 border-dashed border-chart-2 bg-chart-2/20' },
  frameworks: { whole: 'bg-chart-2/40', part: 'border border-b-0 border-dashed border-chart-2/60 bg-chart-2/10' },
  direct: { whole: DIRECT_FILL, part: 'border border-b-0 border-dashed border-primary bg-primary/15' },
} as const

const isPartYear = (year: number) => year > SEAP_WHOLE_YEAR

/**
 * One firm and the institution, year by year: contracts and frameworks by
 * number, direct purchases by lei, each on its own scale and its own line.
 * The lei scale (`leiMax`) is the same for every firm of the page.
 */
export function PairYears({ pair, current, leiMax, className }: { readonly pair: Pair; readonly current: number | null; readonly leiMax: number; readonly className?: string }) {
  const countMax = Math.max(1, ...pair.years.map((year) => year.contracts + year.frameworks))
  return (
    <figure className={className} aria-label={t`Contractele și achizițiile directe dintre instituție și firmă, pe ani`}>
      <div className="flex gap-1.5">
        {pair.years.map((year) => {
          const records = year.contracts + year.frameworks
          const counts =
            records === 0
              ? t`niciun contract`
              : [year.contracts > 0 ? contractsCount(year.contracts) : null, year.frameworks > 0 ? frameworksCount(year.frameworks) : null].filter(Boolean).join(', ')
          const direct = year.directLei !== null ? t`achiziții directe: ${moneyText(year.directLei)}` : null
          const incomplete = isPartYear(year.year) ? t`an incomplet` : null
          const fill = incomplete ? 'part' : 'whole'
          return (
            <MarkTip
              key={year.year}
              tip={
                <TipLines value={year.year} label={counts}>
                  {direct ? <p className="text-muted-foreground">{direct}</p> : null}
                  {incomplete ? <p className="text-muted-foreground">{incomplete}</p> : null}
                </TipLines>
              }
            >
              <button type="button" aria-label={`${year.year}: ${[counts, direct, incomplete].filter(Boolean).join(', ')}`} className={COLUMN_CLASS}>
                <span className="flex h-20 w-full flex-col justify-end border-b border-foreground/20 group-hover:opacity-80">
                  {records > 0 ? <span className="mb-0.5 text-center text-xs tabular-nums text-muted-foreground">{records}</span> : null}
                  {year.frameworks > 0 ? <span className={cn('block w-full', PAIR_FILLS.frameworks[fill])} style={{ height: `${(year.frameworks / countMax) * 72}%` }} /> : null}
                  {year.contracts > 0 ? <span className={cn('block w-full', PAIR_FILLS.contracts[fill])} style={{ height: `${(year.contracts / countMax) * 72}%` }} /> : null}
                </span>
                {pair.directLei !== null ? (
                  <span className="mt-2 flex h-10 w-full items-end border-b border-foreground/20 group-hover:opacity-80">
                    {year.directLei ? (
                      <span className={cn('block w-full', PAIR_FILLS.direct[fill])} style={{ height: `${Math.max((year.directLei / leiMax) * 100, 6)}%` }} />
                    ) : null}
                  </span>
                ) : null}
                <MonoLabel className={cn('mt-1.5 text-center tabular-nums', year.year === current ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                  {`'${String(year.year).slice(2)}`}
                </MonoLabel>
              </button>
            </MarkTip>
          )
        })}
      </div>
    </figure>
  )
}

/** What `PairYears` draws, said once under the charts: the colours used, how much the tallest lei bar is, and the year not whole. */
export function PairLegend({ pairs, leiMax }: { readonly pairs: readonly Pair[]; readonly leiMax: number }) {
  const most = moneyText(leiMax)
  const entries = [
    { key: 'contracts', show: pairs.some((pair) => pair.contracts > 0), tone: PAIR_FILLS.contracts.whole, label: t`contracte, număr` },
    { key: 'frameworks', show: pairs.some((pair) => pair.frameworks > 0), tone: PAIR_FILLS.frameworks.whole, label: t`acorduri-cadru, număr` },
    { key: 'direct', show: leiMax > 0, tone: PAIR_FILLS.direct.whole, label: t`achiziții directe, lei (cel mult ${most} într-un an)` },
    ...(pairs[0]?.years ?? [])
      .filter(({ year }) => isPartYear(year))
      .map(({ year: partYear }) => ({ key: String(partYear), show: true, tone: 'border border-dashed border-muted-foreground', label: t`${partYear}: an incomplet` })),
  ]
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
      {entries
        .filter((entry) => entry.show)
        .map((entry) => (
          <span key={entry.key} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2.5', entry.tone)} aria-hidden="true" />
            {entry.label}
          </span>
        ))}
    </p>
  )
}
