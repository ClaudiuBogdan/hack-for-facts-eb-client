import { useRef } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { ChristmasScenery } from '@/features/landing/components/christmas/christmas-scenery'
import { useChristmasMotion } from '@/features/landing/components/christmas/use-christmas-motion'
import { CountUpValue } from '@/features/landing/components/count-up'
import { CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { cn } from '@/lib/utils'
import hat from '../art/santa-hat.avif?no-inline'
import team from '../art/santa-team.avif?no-inline'
import teamSmall from '../art/santa-team-small.avif?no-inline'
import { CASES, CONTRACTS_LEI, EMPLOYEES, PROFIT, SANTA_CUI, SANTA_SINCE } from '../lib/santa-data'
import { useNumbers } from '../lib/use-numbers'
import { Bubble } from './santa-parts'

/** Clear of the title and of Santa's hat: in the margins where there are any. */
const BALLS = {
  gold: 'right-[84px] max-[374px]:hidden sm:right-[120px] lg:right-[7.5%]',
  red: 'right-[8px] sm:right-[36px] lg:right-[2.5%]',
  white: 'hidden lg:left-[2.5%] min-[1400px]:block',
}

const FACT = 'font-normal text-foreground underline decoration-primary/50 decoration-2 underline-offset-[0.3em]'

/** The company's name, wearing its owner's hat, and its management, photographed on the snow. */
export function SantaHero() {
  const ref = useRef<HTMLElement>(null)
  useChristmasMotion(ref, true)
  return (
    <section ref={ref} className="xmas-hero relative overflow-hidden border-b">
      <TwoLayerLattice idPrefix="santa-hero" />
      <ChristmasScenery balls={BALLS} standing />
      <RuledFrame marker="hero" className="pt-24 sm:pt-32 lg:pt-36">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="relative min-w-0 lg:col-span-6 lg:pb-32">
            <p className="text-lg leading-snug text-muted-foreground sm:text-xl">
              <Trans>
                Ce firmă are Moș Crăciun? <span className="block whitespace-nowrap sm:inline">L-am căutat.</span>
              </Trans>
            </p>
            <h1 className="relative mt-[0.95em] text-[3.25rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground sm:text-7xl xl:text-[5.25rem]">
              <span data-xmas="" suppressHydrationWarning aria-hidden="true" className="pointer-events-none absolute inset-0">
                <img src={hat} alt="" draggable={false} loading="lazy" decoding="async" fetchPriority="high" className="santa-hat" />
              </span>
              <Trans>
                Moș Crăciun
                <br />
                Laponia
              </Trans>
            </h1>
            <p className="mt-6 max-w-[36ch] text-lg leading-relaxed text-muted-foreground sm:text-xl sm:leading-relaxed">
              <Trans>
                <span className={FACT}>Societate cu Reni și Livrări</span> (SRL) din <span className={FACT}>Rovaniemi, Laponia</span>, înregistrată în <span className={FACT}>{SANTA_SINCE}</span>.
              </Trans>
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2.5 text-sm">
              <span className="inline-flex items-center gap-2 rounded-md border bg-background px-2.5 py-1 font-medium text-foreground">
                <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
                <Trans>În funcțiune, o noapte pe an</Trans>
              </span>
              <span className="font-mono text-muted-foreground">
                <Trans>CUI</Trans> <span className="text-foreground">{SANTA_CUI}</span>
              </span>
            </div>
            <p className="mt-4 text-sm font-semibold text-foreground">
              <Trans>Pagină inventată, de Crăciun.</Trans>
            </p>
          </div>
          <div className="relative -mx-4 mt-10 self-end sm:mx-0 lg:col-span-6 lg:-ml-24 lg:-mr-14 lg:mt-0">
            <Bubble tail="left" className="left-[66%] top-[7%] sm:text-base">
              <Trans>Ho ho ho!</Trans>
            </Bubble>
            <img
              src={team}
              srcSet={`${teamSmall} 860w, ${team} 1320w`}
              sizes="(min-width: 64rem) 690px, 100vw"
              width={1320}
              height={652}
              alt={t`Moș Crăciun cu un ren, un contabil cu dosarul în mână, doi spiriduși și două cadouri`}
              fetchPriority="high"
              decoding="async"
              draggable={false}
              className="relative mb-2.5 block h-auto w-full select-none sm:mb-1.5"
            />
          </div>
        </div>
      </RuledFrame>
    </section>
  )
}

/** The file in four figures, each leading to its band. */
export function SantaFigures() {
  const { locale } = useNumbers()
  const figures = [
    { href: '#salariati', value: EMPLOYEES, digits: 0, unit: null, label: t`Salariați, 2025` },
    { href: '#profit', value: PROFIT / 1e6, digits: 2, unit: t`mil. lei`, label: t`Profit net, 2025` },
    { href: '#contracte', value: CONTRACTS_LEI / 1e6, digits: 2, unit: t`mil. lei`, label: t`Contracte cu statul` },
    { href: '#procese', value: CASES.length, digits: 0, unit: null, label: t`Procese pe rol` },
  ]
  return (
    <section aria-label={t`Firma în cifre`} className="border-b bg-muted/20">
      <RuledFrame>
        <CruxMarks />
        <dl className="-mx-5 grid grid-cols-2 sm:-mx-8 lg:grid-cols-4">
          {figures.map((figure, i) => (
            <div key={figure.href} data-reveal className={cn('relative flex flex-col px-5 py-6 transition-colors hover:bg-muted/50 sm:px-8 sm:py-7', i % 2 === 1 && 'border-l', i >= 2 && 'border-t lg:border-t-0', i >= 1 && 'lg:border-l')}>
              <dt className="order-2 mt-2.5">
                <MonoLabel className="block leading-relaxed text-foreground">
                  <a href={figure.href} className="after:absolute after:inset-0 focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">
                    {figure.label}
                  </a>
                </MonoLabel>
              </dt>
              <dd className="order-1 flex items-baseline gap-1.5 text-3xl font-semibold tabular-nums tracking-tight text-foreground sm:text-4xl">
                <CountUpValue value={figure.value} digits={figure.digits} locale={locale} />
                {figure.unit ? <span className="shrink-0 whitespace-nowrap text-sm font-medium tracking-normal text-muted-foreground">{figure.unit}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      </RuledFrame>
    </section>
  )
}
