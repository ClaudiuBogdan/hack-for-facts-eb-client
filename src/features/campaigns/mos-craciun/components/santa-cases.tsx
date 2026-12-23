import { Trans, useLingui } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'
import doll from '../art/santa-doll.avif?no-inline'
import socks from '../art/santa-socks.avif?no-inline'
import train from '../art/santa-train.avif?no-inline'
import { CASES, type CourtCase } from '../lib/santa-data'
import { BandTitle, Bubble, RealLink } from './santa-parts'

const TOY: Readonly<Record<CourtCase['key'], { readonly src: string; readonly width: number }>> = { train: { src: train, width: 512 }, socks: { src: socks, width: 458 }, doll: { src: doll, width: 410 } }
const OUTCOME: Readonly<Record<CourtCase['key'], string>> = { train: 'text-red-700 dark:text-red-400', socks: 'text-amber-700 dark:text-amber-400', doll: 'text-primary' }

/** Three complaints, each beside its evidence. */
export function SantaCases() {
  const { i18n } = useLingui()
  const count = CASES.length
  return (
    <section id="procese" className="scroll-mt-4 border-b bg-muted/20">
      <RuledFrame className="pt-16 sm:pt-24">
        <div className="flex flex-col gap-x-10 gap-y-4 pb-10 sm:pb-14 lg:flex-row lg:items-end lg:justify-between">
          <BandTitle className="lg:max-w-[16ch]">
            <Trans>Și procese pentru jucării stricate</Trans>
          </BandTitle>
          <p data-reveal className="text-lg text-muted-foreground">
            <Trans>
              <strong className="font-semibold text-foreground">{count} dosare</strong> la Judecătoria Polul Nord
            </Trans>
          </p>
        </div>
        <ul className="-mx-5 grid grid-cols-1 border-t sm:-mx-8 md:grid-cols-3">
          {CASES.map((item, i) => (
            <li key={item.key} data-reveal className={cn('flex flex-col bg-background', i > 0 && 'border-t md:border-l md:border-t-0')}>
              <div className="relative flex h-60 items-end justify-center px-6 pt-8 sm:h-72">
                {item.key === 'doll' ? (
                  <Bubble tail="left" className="right-3 top-7 lg:right-6">
                    <span lang="fi">Hyvää joulua!</span>
                  </Bubble>
                ) : null}
                <img src={TOY[item.key].src} alt="" width={TOY[item.key].width} height={440} loading="lazy" decoding="async" draggable={false} className={cn('w-auto max-w-full select-none object-contain', item.key === 'train' ? 'h-[96%] translate-y-[11%]' : 'h-[92%]')} />
              </div>
              <div className="flex flex-1 flex-col px-5 pb-6 pt-6 sm:px-8 sm:pb-8">
                <p className="font-mono text-sm text-muted-foreground">
                  <Trans>Dosar {item.number}</Trans>
                </p>
                <h3 className="mt-2 text-2xl font-bold leading-tight tracking-[-0.02em] text-foreground text-balance">{i18n._(item.complaint)}</h3>
                <p className="mb-5 mt-2 text-base text-muted-foreground">{i18n._(item.claimant)}</p>
                <p className={cn('mt-auto border-t pt-4 text-base font-semibold', OUTCOME[item.key])}>{i18n._(item.outcome)}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="-mx-5 flex justify-end border-t px-5 py-3 sm:-mx-8 sm:px-8">
          <RealLink to="/justice">
            <Trans>Vezi dosarele reale</Trans>
          </RealLink>
        </div>
      </RuledFrame>
    </section>
  )
}
