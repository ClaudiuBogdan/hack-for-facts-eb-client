import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CountUpValue } from '@/features/landing/components/count-up'
import { cn } from '@/lib/utils'
import cap from '../art/santa-cap.avif?no-inline'
import { PROFIT, PROFIT_GROWTH_PERCENT, YEARS } from '../lib/santa-data'
import { useNumbers } from '../lib/use-numbers'
import { BandTitle, RealLink } from './santa-parts'

/** The top of the scale, in lei: a little over the best year. */
const MOST = 27_000_000

/** Ten years of net profit. It snows on the good ones. */
export function SantaProfit() {
  const { locale, millions, decimal } = useNumbers()
  const growth = decimal(PROFIT_GROWTH_PERCENT, 2)
  return (
    <section id="profit" className="scroll-mt-4 border-b bg-muted/20">
      <RuledFrame className="py-16 sm:py-24">
        <div className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <BandTitle>
              <Trans>
                Profitul crește.
                <br />
                De Crăciun, normal.
              </Trans>
            </BandTitle>
            <p data-reveal className="mt-8">
              <span className="block text-[3.25rem] font-extrabold leading-none tracking-[-0.045em] tabular-nums text-primary sm:text-7xl lg:text-6xl xl:text-7xl">
                <CountUpValue value={PROFIT} digits={0} locale={locale} />
              </span>
              <span className="mt-3 block text-lg text-muted-foreground">
                <Trans>lei profit net în 2025</Trans>
              </span>
            </p>
            <p data-reveal className="mt-5 text-lg text-muted-foreground">
              <Trans>
                <strong className="font-semibold text-foreground">+{growth}%</strong> față de 2024, în lapte și prăjituri
              </Trans>
            </p>
            <RealLink to="/companies" className="mt-4 hidden lg:inline-flex">
              <Trans>Vezi profitul firmelor reale</Trans>
            </RealLink>
          </div>
          <figure data-reveal className="lg:col-span-7">
            <figcaption className="text-sm text-muted-foreground">
              <Trans>Profit net pe an, în milioane de lei</Trans>
            </figcaption>
            <ol className="santa-chart relative mt-10 grid grid-cols-10" style={{ height: 'calc(var(--plot) + var(--loss))' }}>
              {YEARS.map(({ year, profit }, i) => {
                const loss = profit < 0
                const newest = i === YEARS.length - 1
                const high = `calc(var(--plot) * ${(Math.abs(profit) / MOST).toFixed(4)})`
                return (
                  <li key={year} className="relative" style={{ ['--i' as string]: i }}>
                    <span className="sr-only">{t`${year}: ${millions(profit)} milioane de lei`}</span>
                    <span aria-hidden="true" className="absolute inset-x-[11%]" style={loss ? { top: 'var(--plot)', height: high } : { bottom: 'var(--loss)', height: high }}>
                      <span data-loss={loss ? '' : undefined} className={cn('santa-bar absolute inset-0', loss ? 'rounded-b bg-[#b3131f] dark:bg-[#e0444a]' : newest ? 'rounded-t bg-primary' : 'rounded-t bg-primary/45')} />
                      {loss ? null : <img src={cap} alt="" loading="lazy" decoding="async" draggable={false} className="santa-cap absolute bottom-full left-[-9.4%] mb-[-13%] h-auto w-[118.8%] max-w-none select-none" />}
                      <span className={cn('santa-value absolute inset-x-[-20%] text-center text-[0.6875rem] font-medium tabular-nums sm:text-sm', loss ? 'top-full mt-1.5 text-[#b3131f] dark:text-[#ff7a7f]' : 'bottom-full mb-[42%] text-foreground')}>{millions(profit)}</span>
                    </span>
                    <span aria-hidden="true" className={cn('absolute inset-x-[-10%] bottom-0 text-center text-[0.6875rem] tabular-nums sm:text-sm', newest ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                      <span className="max-[350px]:hidden">20</span>
                      {year % 100}
                    </span>
                  </li>
                )
              })}
              <li aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-foreground/40" style={{ top: 'var(--plot)' }} />
              <li className="santa-value absolute left-1/2 pl-1 text-sm leading-tight text-foreground sm:pl-2 sm:text-base sm:leading-tight" style={{ top: 'calc(var(--plot) + 10px)', ['--i' as string]: 9 }}>
                <Trans>
                  hornurile,
                  <br />
                  în carantină
                </Trans>
              </li>
            </ol>
          </figure>
          <RealLink to="/companies" className="-mt-4 lg:hidden">
            <Trans>Vezi profitul firmelor reale</Trans>
          </RealLink>
        </div>
      </RuledFrame>
    </section>
  )
}
