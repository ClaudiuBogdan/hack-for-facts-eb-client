import { useId } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { amount, billion } from './numbers'
import { publicBudget, total } from './api/proposal'
import { frame, Outbound, sectionTitle } from './shared'
import { cn } from '@/lib/utils'

const { proposalRon: proposal, preliminary2026Ron: previous, sources } = publicBudget
const revenue = Math.round((proposal.revenue / proposal.expenditure) * 100)
const gap = 100 - revenue
const investmentDrop = previous.investment - proposal.investment
const spendingDrop = previous.expenditure - proposal.expenditure
const otherRise = investmentDrop - spendingDrop

/** Each dot stands for one leu out of 100, rounded once. Exact inputs are in the source section. */
function HundredLei() {
  const id = useId()
  const rows = Math.floor(revenue / 20) * 10
  const rest = (revenue % 20) * 10
  return (
    <div>
      <h3 className="text-xl font-medium tracking-tight sm:text-2xl">{t`Din fiecare 100 de lei propuși pentru cheltuieli`}</h3>
      <svg viewBox="0 0 200 50" className="my-5 w-full" aria-hidden="true">
        <defs>
          <pattern id={id} patternUnits="userSpaceOnUse" width="10" height="10">
            <rect x="1" y="1" width="8" height="8" rx="1" fill="white" />
          </pattern>
          <mask id={id + '-cells'}>
            <rect width="200" height="50" fill={`url(#${id})`} />
          </mask>
        </defs>
        <g mask={`url(#${id}-cells)`}>
          <rect width="200" height="50" fill="#ffac84" />
          <rect width="200" height={rows} fill="#89c5ff" />
          <rect y={rows} width={rest} height="10" fill="#89c5ff" />
        </g>
      </svg>
      <div className="grid gap-3 text-[15px] leading-5 sm:text-base">
        <div className="flex items-start gap-3">
          <b className="inline-block w-[4.3rem] shrink-0 text-[1.25rem] font-semibold tracking-tight text-[#89c5ff]">{t`${revenue} lei`}</b>
          <span className="text-white/85">
            <Trans>ar fi acoperiți din veniturile estimate.</Trans>
          </span>
        </div>
        <div className="flex items-start gap-3">
          <b className="inline-block w-[4.3rem] shrink-0 text-[1.25rem] font-semibold tracking-tight text-[#ffac84]">{t`${gap} lei`}</b>
          <span className="text-white/85">
            <Trans>ar rămâne de finanțat. Această diferență este deficitul.</Trans>
          </span>
        </div>
      </div>
    </div>
  )
}

export function PublicTotal() {
  return (
    <section id="total" className="scroll-mt-12 bg-[#101f40] py-10 text-white sm:py-14 lg:py-[4.75rem]">
      <div className={frame}>
        <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#aacfff]">
              {t`Bugetul general consolidat · Proiect 2027`}
            </div>
            <h2 className={cn(sectionTitle, 'mt-4')}>{t`Cât se propune să cheltuim din toate bugetele publice?`}</h2>
            <div className="mb-4 mt-4 flex flex-wrap items-baseline gap-x-3 text-xl font-medium leading-none tracking-tight">
              <strong className="text-[clamp(3.2rem,5.5vw,5.4rem)] font-[650] tracking-[-0.06em]">{billion(proposal.expenditure)}</strong>
              {t`miliarde de lei`}
            </div>
            <p className="max-w-xl text-pretty leading-relaxed text-white/85">
              <Trans>
                Pe lângă bugetul de stat, aici intră și bugetele locale, pensiile publice și fondul asigurărilor de sănătate. Transferurile
                între bugete se numără o singură dată.
              </Trans>{' '}
              <strong className="font-semibold text-white">
                <Trans>Cele {amount(total.draft27)} de mai sus nu se adună la acest total.</Trans>
              </strong>
            </p>
          </div>
          <HundredLei />
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-6 sm:mt-10">
          <p className="max-w-[46rem] text-pretty leading-relaxed text-white/80">
            <Trans>
              Față de estimarea pe 2026, investițiile scad cu <strong>{amount(investmentDrop)}</strong>, iar celelalte cheltuieli cresc cu{' '}
              <strong>{amount(otherRise)}</strong>. În total, scăderea e de {amount(spendingDrop)}.
            </Trans>
          </p>
          <span className="flex flex-wrap gap-4 text-sm text-white/90">
            <Outbound url={sources[0].url}>{t`Raport, p. 16`}</Outbound>
            <Outbound url={sources[1].url}>{t`Investiții, p. 25`}</Outbound>
          </span>
        </div>
      </div>
    </section>
  )
}
