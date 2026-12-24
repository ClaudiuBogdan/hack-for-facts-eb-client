import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { domains, change, flips, ordered, type BudgetLine, type Base } from './api/proposal'
import { useProposalTotals } from './api/use-proposal-totals'
import { ChangeWeave } from './weave/change-weave'
import { label } from './names'
import { lineLink, listByInstitution, PATH, route, useBase } from './navigation'
import { amount, percent, sign, tone } from './numbers'
import { AxisChooser, Delta, ReferenceSelect, Section, sectionTitle } from './shared'

function ChangeColumn({
  lines,
  base,
  scale,
  up,
}: {
  readonly lines: readonly BudgetLine[]
  readonly base: Base
  readonly scale: number
  readonly up: boolean
}) {
  const changeSum = lines.reduce((acc, row) => acc + change(row.valuesRon, base).delta, 0)
  const Icon = up ? ArrowUp : ArrowDown
  return (
    <div>
      <div className="flex items-center justify-between border-b pb-3 font-semibold tracking-tight">
        <h3 className="flex items-center gap-1.5">
          <Icon className={cn('size-5', tone(changeSum))} aria-hidden="true" />
          {up ? t`Creșteri` : t`Scăderi`} <span className="font-medium text-foreground/70">({lines.length})</span>
        </h3>
        <span className={cn('tabular-nums', tone(changeSum))}>
          {sign(changeSum)}
          {amount(Math.abs(changeSum))}
        </span>
      </div>
      <ol>
        {lines.slice(0, 4).map((row) => {
          const { delta } = change(row.valuesRon, base)
          return (
            <li key={row.id}>
              <Link {...lineLink(row.id)} className="group block border-b py-4">
                <div className="flex items-center justify-between gap-2 text-sm sm:text-[15px]">
                  <span className="font-medium underline-offset-2 group-hover:underline">{label(row)}</span>
                  <span className="shrink-0 text-xs">
                    <Delta line={row} base={base} />
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-3">
                  <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-sm bg-muted">
                    <span
                      className={cn('block h-full rounded-sm', up ? 'bg-primary' : 'bg-[#cb495d]')}
                      style={{ width: `${(Math.abs(delta) / scale) * 100}%` }}
                    />
                  </span>
                  <span className="min-w-[7.5rem] text-right text-sm font-semibold tabular-nums">
                    {sign(delta)}
                    {amount(Math.abs(delta))}
                  </span>
                </div>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function comparisonSummary(base: Base, baseline: string) {
  if (base === 'old27') return t`În martie 2026, Guvernul estima că va cheltui ${baseline} în 2027.`
  if (base === 'initial26') return t`În martie 2026, Parlamentul a aprobat cheltuieli de ${baseline} pentru anul 2026, înainte de rectificări.`
  return t`Pentru 2026, Guvernul estimează cheltuieli de ${baseline} din bugetul de stat.`
}

export function Changes() {
  const { total, institutions } = useProposalTotals()
  const base = useBase()
  const byInstitution = listByInstitution(route.useSearch())
  const lines = ordered(byInstitution ? institutions : domains, base)
  const rising = lines.filter((line) => change(line.valuesRon, base).delta > 0)
  const falling = lines.filter((line) => change(line.valuesRon, base).delta < 0).reverse()
  const scale = Math.max(...lines.map((line) => Math.abs(change(line.valuesRon, base).delta)))
  const { delta } = change(total, base)
  const proposal = amount(total.draft27)
  const difference = amount(Math.abs(delta))
  const count = lines.filter(flips).length
  // Keep the example on the same axis as its link to the filtered table.
  const example = lines.find((line) => line.id === (byInstitution ? 'i35' : 'd83'))!
  const aboveEstimate = change(example.valuesRon, 'prelim26').percent
  const belowInitial = change(example.valuesRon, 'initial26').percent
  return (
    <Section id="schimbari">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className={sectionTitle}>{t`Ce crește și ce scade în bugetul de stat?`}</h2>
        </div>
        <ReferenceSelect hash="schimbari" />
      </div>
      <p className="mt-4 max-w-[52rem] text-pretty leading-relaxed text-foreground/80">
        {comparisonSummary(base, amount(total[base]))}{' '}
        <strong className="font-semibold text-foreground">
          {delta > 0
            ? t`Pentru 2027, Guvernul propune ${proposal}, cu ${difference} mai mult.`
            : t`Pentru 2027, Guvernul propune ${proposal}, cu ${difference} mai puțin.`}
        </strong>
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b">
        <AxisChooser kind={byInstitution ? 'institution' : 'domain'} hash="schimbari" />
        <span className="change-phone-note pb-2 text-[13px] text-foreground/70 sm:pb-0">{t`Cele mai mari patru diferențe în lei din fiecare grup`}</span>
      </div>
      <ChangeWeave rising={rising} falling={falling} base={base} />
      <div className="change-phone mt-6 grid gap-8 md:grid-cols-2 md:gap-10 lg:gap-16">
        <ChangeColumn lines={rising} base={base} scale={scale} up />
        <ChangeColumn lines={falling} base={base} scale={scale} up={false} />
      </div>
      <div className="mt-5">
        <Link
          to={PATH}
          hash="tabel"
          preload={false}
          search={(old) => ({
            ...old,
            lista: byInstitution ? 'institutii' : 'domenii',
            ordine: 'diferenta',
            sens: undefined,
            q: undefined,
          })}
          className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
        >
          {t`Vezi toate diferențele`}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <aside className="mt-8 border-l-[3px] border-primary bg-primary/5 px-5 py-5 sm:px-7">
        <h3 className="text-xl font-semibold tracking-tight">{t`Cum poate aceeași sumă să arate și o creștere, și o scădere?`}</h3>
        <p className="my-2 max-w-[55rem] text-pretty leading-relaxed text-foreground/85">
          <Trans>
            La{' '}
            <Link {...lineLink(example.id)} className="font-medium text-primary underline underline-offset-2">
              {label(example)}
            </Link>
            , propunerea pe 2027 e cu <strong>{percent(aboveEstimate, false)}</strong> peste cheltuielile estimate pentru 2026, dar cu{' '}
            <strong>{percent(belowInitial, false)}</strong> sub suma aprobată inițial pentru 2026.
          </Trans>
        </p>
        <Link
          to={PATH}
          hash="tabel"
          preload={false}
          search={(old) => ({ ...old, lista: byInstitution ? 'institutii' : 'domenii', sens: 'schimbat', q: undefined })}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          {byInstitution
            ? t`Vezi cele ${count} instituții unde se schimbă sensul`
            : t`Vezi cele ${count} domenii unde se schimbă sensul`}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </aside>
    </Section>
  )
}
