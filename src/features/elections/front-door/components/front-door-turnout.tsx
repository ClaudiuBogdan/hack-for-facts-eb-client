import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HomeBand } from '@/features/procurement/components/home/home-section-nav'
import { cn } from '@/lib/utils'
import { useAnnulledDays, useTurnoutDays } from '../../analytics/hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { HATCH } from '../../analytics/lib/map-shades'
import type { TurnoutDay } from '../../analytics/lib/turnout'
import { dayDate, dayLabel, familyLabel, specOf, type TurnoutFamily } from '../../analytics/lib/turnout-days'
import { analyticsSearch } from '../lib/front-door'
import { BandMore, BandPending } from './front-door-parts'

/** A kind of election's colour: navy steps from the design system, the local days muted. */
const FAMILY_FILL: Readonly<Record<TurnoutFamily, string>> = {
  presidential: 'bg-choropleth-5',
  parliamentary: 'bg-choropleth-3',
  european: 'bg-choropleth-2',
  local: 'bg-muted-foreground/45',
}
const FAMILY_ORDER: readonly TurnoutFamily[] = ['presidential', 'parliamentary', 'european', 'local']

/**
 * How many voted on every national ballot, 1990–2025 (the Prezență view's read): a column per ballot (two on one day
 * are two columns), as tall as the count, coloured by the kind of election. A ballot the data has no count for is
 * outlined, never drawn as 0; an annulled round is hatched. The rate appears only where the API serves one (owner, 29 November 2026).
 */
export function TurnoutBand() {
  const format = useAnalyticsFormat()
  const days = useTurnoutDays()
  const annulled = useAnnulledDays()
  const millions = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const list = days.data ?? []
  const widest = Math.max(1, ...list.map((day) => day.voted ?? 0))
  const missing = list.some((day) => day.voted === null)
  const year = (day: TurnoutDay | undefined) => (day ? dayDate(day.key).slice(0, 4) : '')
  const describe = (day: TurnoutDay) =>
    [
      dayLabel(day.key),
      day.voted === null ? t`numărul votanților nu e în date` : t`${millions.format(day.voted / 1_000_000)} mil. au votat`,
      ...(day.rate === null ? [] : [t`prezență ${format.pct(day.rate)}`]),
      ...(annulled.has(day.key) ? [t`tur anulat`] : []),
    ].join(', ')
  return (
    <HomeBand id="prezenta" labelledBy="alegeri-prezenta-titlu">
      <HubSectionHead
        titleId="alegeri-prezenta-titlu"
        title={list.length ? t`Câți au votat, ${year(list[0])}–${year(list[list.length - 1])}` : t`Câți au votat`}
        lede={
          <>
            {t`Fiecare scrutin pe țară: prezidențiale, parlamentare, europarlamentare și locale. Rata prezenței este calculată din cifrele oficiale, acolo unde este disponibilă.`}{' '}
            <HubInfoNote>
              {t`Listele de alegători nu numără aceeași populație de la o alegere la alta (listele permanente, cele suplimentare, străinătatea), așa că rata pe țară apare doar unde cele două cifre numără aceiași alegători.`}
            </HubInfoNote>
          </>
        }
        aside={
          <BandMore link={(className, children) => <Link to="/alegeri/analize" search={analyticsSearch('prezenta', 'timp') as never} className={className}>{children}</Link>}>
            {t`Prezența, scrutin cu scrutin și pe județe`}
          </BandMore>
        }
      />
      {days.isPending ? <BandPending className="min-h-56">{t`Aici apar toate scrutinele pe țară, cu câți au votat la fiecare.`}</BandPending> : null}
      {days.isError ? <p className="mt-10 text-sm text-muted-foreground">{t`Nu am putut citi prezența. Reîncearcă peste câteva secunde.`}</p> : null}
      {list.length ? (
        <figure className="mt-10" data-testid="alegeri-prezenta">
          <ol className="flex h-56 items-end gap-[3px] border-b" role="img" aria-label={`${t`Câți au votat`}: ${list.map(describe).join('; ')}`}>
            {list.map((day) => (
              <li key={day.key} className="flex h-full min-w-0 flex-1 items-end" title={describe(day)}>
                {day.voted === null ? (
                  <span data-day={day.key} className="block h-full w-full border border-dashed border-muted-foreground/50" />
                ) : (
                  <span
                    data-day={day.key}
                    className={cn('block w-full', annulled.has(day.key) ? cn(HATCH, 'border border-muted-foreground/60') : FAMILY_FILL[specOf(day.key).family])}
                    style={{ height: `${(100 * day.voted) / widest}%` }}
                  />
                )}
              </li>
            ))}
          </ol>
          <div className="mt-1.5 flex justify-between text-xs tabular-nums text-muted-foreground" aria-hidden="true">
            <span>{year(list[0])}</span>
            <span>{year(list[list.length - 1])}</span>
          </div>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-foreground" aria-hidden="true">
            {FAMILY_ORDER.map((family) => (
              <li key={family} className="inline-flex items-center gap-1.5">
                <span className={cn('size-2.5 rounded-[2px]', FAMILY_FILL[family])} />
                {familyLabel(family)}
              </li>
            ))}
            {annulled.size ? (
              <li className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className={cn('size-2.5 rounded-[2px] border border-muted-foreground/60', HATCH)} />
                {t`tur anulat`}
              </li>
            ) : null}
            {missing ? (
              <li className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2.5 rounded-[2px] border border-dashed border-muted-foreground/50" />
                {t`nu e în date`}
              </li>
            ) : null}
          </ul>
        </figure>
      ) : null}
    </HomeBand>
  )
}
