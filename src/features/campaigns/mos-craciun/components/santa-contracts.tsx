import { useRef } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import bunny from '../art/santa-bunny.avif?no-inline'
import { CONTRACTS, CONTRACTS_LEI } from '../lib/santa-data'
import { useAway } from '../lib/use-away'
import { useNumbers } from '../lib/use-numbers'
import { BandTitle, RealLink, SnowOnTop } from './santa-parts'

/** Four contracts, and the one who might have won them, on his way out. */
export function SantaContracts() {
  const { i18n } = useLingui()
  const { whole, millions } = useNumbers()
  const ref = useRef<HTMLElement>(null)
  useAway(ref)
  const total = millions(CONTRACTS_LEI)
  const count = CONTRACTS.length
  return (
    <section ref={ref} id="contracte" className="scroll-mt-4 overflow-hidden border-b">
      <RuledFrame className="pt-16 sm:pt-24">
        <div className="grid grid-cols-1 gap-x-12 lg:grid-cols-12">
          <div className="pb-4 lg:col-span-7 lg:pb-20">
            <BandTitle>
              <Trans>Are și contracte cu statul</Trans>
            </BandTitle>
            <p data-reveal className="mt-4 text-lg text-muted-foreground">
              <Trans>
                <strong className="font-semibold text-foreground">{total} mil. lei</strong> în {count} contracte
              </Trans>
            </p>
            <div data-reveal className="relative mt-10">
              <SnowOnTop />
              <ul className="rounded-lg border bg-background">
                {CONTRACTS.map((contract, i) => (
                  <li key={contract.lei} className={i > 0 ? 'border-t px-5 py-4 sm:px-6' : 'px-5 pb-4 pt-5 sm:px-6'}>
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-lg font-semibold tracking-tight text-foreground">{i18n._(contract.authority)}</span>
                      <span className="whitespace-nowrap text-base font-semibold tabular-nums text-foreground sm:text-lg">
                        {whole(contract.lei)} <span className="font-normal text-muted-foreground">{t`lei`}</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground sm:text-base">{i18n._(contract.subject)}</p>
                    <span aria-hidden="true" className="santa-share mt-3 block h-1 rounded-full bg-primary/70" style={{ width: `${Math.max(1.6, (contract.lei / CONTRACTS[0].lei) * 100).toFixed(2)}%` }} />
                  </li>
                ))}
              </ul>
            </div>
            <RealLink to="/procurement" className="mt-4">
              <Trans>Vezi contractele reale cu statul</Trans>
            </RealLink>
          </div>
          <div data-reveal className="flex items-end justify-between gap-4 lg:col-span-5 lg:h-full lg:flex-col lg:items-end lg:justify-end lg:gap-6">
            <p className="max-w-[12ch] self-center pb-8 text-2xl font-extrabold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-3xl lg:max-w-none lg:self-auto lg:pb-0 lg:text-right lg:text-4xl">
              <Trans>
                Un singur ofertant.
                <br />
                <span className="text-muted-foreground">Iepurașul s-a retras.</span>
              </Trans>
            </p>
            <img src={bunny} alt={t`Iepurașul de Paște pleacă, cu fular albastru și un coș cu ouă`} width={460} height={510} loading="lazy" decoding="async" draggable={false} className="santa-leaves -mr-2 h-auto w-[48%] max-w-[320px] shrink-0 select-none sm:w-[40%] lg:-mr-14 lg:w-[90%] lg:max-w-[390px]" />
          </div>
        </div>
      </RuledFrame>
    </section>
  )
}
