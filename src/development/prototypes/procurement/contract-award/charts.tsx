import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { MarkTip, TipLines } from '@/features/procurement/components/profile/mark-tip'
import { fullDayText } from '@/features/procurement/lib/contract-award-text'
import { frameworksCount } from '@/features/procurement/lib/buyer-text'
import { contractsCount, moneyText } from '@/features/procurement/lib/home-format'
import { cn } from '@/lib/utils'
import { frameworkRoom, OFFERS_LAST, type NoticeRecords, type OffersYear, type Pair } from './model'
import { offersCount } from './text'

/** The page's own drawings. Each is a picture of figures the text beside it also says, so none is read aloud mark by mark. */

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
export function OffersColumns({ offers, current, label, className }: { readonly offers: OffersYear; readonly current: number | null; readonly label: string; readonly className?: string }) {
  const max = Math.max(1, ...offers.columns.map((column) => column.contracts))
  const own = current === null ? null : Math.min(current, OFFERS_LAST)
  const columns = { gridTemplateColumns: `repeat(${offers.columns.length}, minmax(0, 1fr))` }
  return (
    <figure className={className} role="img" aria-label={label}>
      <div aria-hidden="true">
        <div className="grid h-36 items-end gap-1.5 border-b border-foreground/20" style={columns}>
          {offers.columns.map((column) => (
            <MarkTip key={column.offers} tip={<TipLines value={contractsCount(column.contracts)} label={column.offers === OFFERS_LAST ? t`cu 10 oferte sau mai multe` : t`cu ${offersCount(column.offers)}`} />}>
              <span className="group flex h-full flex-col justify-end">
                {column.contracts > 0 ? <span className={cn('mb-1 text-center text-xs tabular-nums', column.offers === own ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{column.contracts}</span> : null}
                <span className={cn('block w-full', column.offers === own ? 'bg-primary' : 'bg-primary/30 group-hover:bg-primary/50')} style={{ height: `${(column.contracts / max) * 80}%` }} />
              </span>
            </MarkTip>
          ))}
        </div>
        <div className="mt-1.5 grid gap-1.5" style={columns}>
          {offers.columns.map((column) => (
            <span key={column.offers} className={cn('text-center text-xs tabular-nums', column.offers === own ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
              {column.offers === OFFERS_LAST ? '10+' : column.offers}
            </span>
          ))}
        </div>
        <p className="mt-1 text-center text-xs text-muted-foreground">
          <Trans>oferte primite</Trans>
        </p>
      </div>
    </figure>
  )
}

/** One firm and the institution, year by year: contracts and frameworks by number, direct purchases by lei, each on its own scale. */
export function PairYears({ pair, current, label, className }: { readonly pair: Pair; readonly current: number | null; readonly label: string; readonly className?: string }) {
  const countMax = Math.max(1, ...pair.years.map((year) => year.contracts + year.frameworks))
  const leiMax = Math.max(1, ...pair.years.map((year) => year.directLei ?? 0))
  const columns = { gridTemplateColumns: `repeat(${pair.years.length}, minmax(0, 1fr))` }
  const tip = (year: Pair['years'][number]) => (
    <TipLines value={year.year} label={year.contracts + year.frameworks === 0 ? t`niciun contract` : [year.contracts > 0 ? contractsCount(year.contracts) : null, year.frameworks > 0 ? frameworksCount(year.frameworks) : null].filter(Boolean).join(', ')}>
      {year.directLei !== null ? <p className="text-muted-foreground">{t`achiziții directe: ${moneyText(year.directLei)}`}</p> : null}
    </TipLines>
  )
  return (
    <figure className={className} role="img" aria-label={label}>
      <div aria-hidden="true">
        <div className="grid h-20 items-end gap-1.5 border-b border-foreground/20" style={columns}>
          {pair.years.map((year) => (
            <MarkTip key={year.year} tip={tip(year)}>
              <span className="group flex h-full flex-col justify-end">
                {year.contracts + year.frameworks > 0 ? <span className="mb-0.5 text-center text-xs tabular-nums text-muted-foreground">{year.contracts + year.frameworks}</span> : null}
                {year.frameworks > 0 ? <span className="block w-full bg-primary/30" style={{ height: `${(year.frameworks / countMax) * 72}%` }} /> : null}
                {year.contracts > 0 ? <span className={cn('block w-full', year.year === current ? 'bg-primary' : 'bg-primary/65 group-hover:bg-primary')} style={{ height: `${(year.contracts / countMax) * 72}%` }} /> : null}
              </span>
            </MarkTip>
          ))}
        </div>
        {pair.directLei !== null ? (
          <div className="mt-1 grid h-8 items-start gap-1.5" style={columns}>
            {pair.years.map((year) => (
              <span key={year.year} className="block w-full bg-chart-sky/60" style={{ height: `${year.directLei ? Math.max((year.directLei / leiMax) * 100, 6) : 0}%` }} />
            ))}
          </div>
        ) : null}
        <div className="mt-1.5 grid gap-1.5" style={columns}>
          {pair.years.map((year) => (
            <MonoLabel key={year.year} className={cn('text-center tabular-nums', year.year === current ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
              {`'${String(year.year).slice(2)}`}
            </MonoLabel>
          ))}
        </div>
      </div>
    </figure>
  )
}

/**
 * A framework agreement and what was ordered under it (`frameworkRoom`): the
 * outline is its ceiling, each segment an order, in the order they came, this
 * one solid.
 */
export function FrameworkBar({ notice, currentId, label, className }: { readonly notice: NoticeRecords; readonly currentId: string; readonly label: string; readonly className?: string }) {
  const room = frameworkRoom(notice)
  if (!room) return null
  const { ceiling, orders } = room
  return (
    <figure className={className} role="img" aria-label={label}>
      <div aria-hidden="true">
        <div className="flex h-10 gap-px border border-primary p-0.5">
          {orders.map((row) => (
            <MarkTip key={row.id} tip={<TipLines value={moneyText(row.amount!)} label={row.day ? fullDayText(row.day) : t`fără dată`} />}>
              <span className={cn('h-full min-w-0.5', row.id === currentId ? 'bg-primary' : 'bg-primary/40 hover:bg-primary/70')} style={{ width: `${(row.amount! / ceiling) * 100}%` }} />
            </MarkTip>
          ))}
        </div>
        <p className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-xs tabular-nums text-muted-foreground">
          <span>{t`comandat: ${moneyText(notice.countedLei)}`}</span>
          <span>{t`plafon: ${moneyText(ceiling)}`}</span>
        </p>
      </div>
    </figure>
  )
}

/** The three colours of `PairYears`, said once under the charts; only the ones a chart uses. */
export function PairLegend({ pairs }: { readonly pairs: readonly Pair[] }) {
  const entries = [
    { key: 'contracts', show: pairs.some((pair) => pair.contracts > 0), tone: 'bg-primary/65', label: t`contracte, număr` },
    { key: 'frameworks', show: pairs.some((pair) => pair.frameworks > 0), tone: 'bg-primary/30', label: t`acorduri-cadru, număr` },
    { key: 'direct', show: pairs.some((pair) => pair.directLei !== null), tone: 'bg-chart-sky/60', label: t`achiziții directe, lei` },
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
