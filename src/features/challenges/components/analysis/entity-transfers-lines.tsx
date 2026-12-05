/**
 * The info card's switch lines (owner, 5 Dec 2026, prototype „explicație"): one short sentence per choice the
 * figures depend on, each followed by a link-style switch, the way the real-values line offers „Arată valorile
 * nominale". A line keeps its words while a figure loads, with a pulse in the figure's place, so nothing reflows.
 */
import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Info } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import { MarkTip } from '@/features/procurement/components/profile/mark-tip'
import { shareOf, type TransferTotals } from './entity-transfers'

export type MoneyFormat = (value: number) => string

/** The other report's expenses for the report line: read, or not known (never a zero). */
export type OtherReportExpenses = { readonly kind: 'loading' } | { readonly kind: 'unknown' } | { readonly kind: 'ready'; readonly value: number }

function Figure({ children }: { readonly children: ReactNode }) {
  return <span className="font-semibold tabular-nums text-foreground">{children}</span>
}

function Pulse({ className = 'w-24' }: { readonly className?: string }) {
  return <span aria-hidden="true" className={`inline-block h-4 animate-pulse rounded bg-muted align-middle ${className}`} />
}

function SwitchLine({ children, action, testId, busy }: { readonly children: ReactNode; readonly action?: ReactNode; readonly testId: string; readonly busy?: boolean }) {
  return (
    <p className="text-sm leading-6 text-foreground/80" data-testid={testId} aria-busy={busy || undefined}>
      {children}
      {action ? <> {action}</> : null}
    </p>
  )
}

function SwitchButton({ onClick, children }: { readonly onClick: () => void; readonly children: ReactNode }) {
  return (
    <Button type="button" variant="link" className="h-auto whitespace-normal p-0 text-left text-sm font-semibold" onClick={onClick}>
      {children}
    </Button>
  )
}

export function TransfersLine({ totals, excluded, onExcludedChange, periodLabel, money }: {
  /** The page's figures, or where they are: still loading, or not readable (an error, or no rows at all). */
  readonly totals: TransferTotals | 'loading' | 'unavailable'
  readonly excluded: boolean
  readonly onExcludedChange: (excluded: boolean) => void
  readonly periodLabel: string
  readonly money: MoneyFormat
}) {
  const includeBack = <SwitchButton onClick={() => onExcludedChange(false)}>{t`Include transferurile`}</SwitchButton>
  if (totals === 'unavailable') {
    // Not knowing is never a zero; while they are left out, the reader keeps the way back.
    return excluded ? <SwitchLine testId="explainer-transfers-line" action={includeBack}>{t`Transferurile nu sunt disponibile pentru aceste date.`}</SwitchLine> : null
  }
  if (totals === 'loading') {
    const amount = <Pulse />
    return excluded ? (
      <SwitchLine testId="explainer-transfers-line" busy action={<Pulse className="w-32" />}>
        <Trans>Cheltuielile sunt arătate fără cele {amount} transferuri către alte bugete. Soldul rămâne pe cifrele întregi.</Trans>
      </SwitchLine>
    ) : (
      <SwitchLine testId="explainer-transfers-line" busy action={<Pulse className="w-32" />}>
        <Trans>Cheltuielile includ {amount} transferuri către alte bugete.</Trans>
      </SwitchLine>
    )
  }
  if (totals.expenseTransfers === 0) {
    return (
      <SwitchLine testId="explainer-transfers-line" action={excluded ? includeBack : undefined}>
        {t`În ${periodLabel}, cheltuielile nu includ transferuri către alte bugete, așa că nu e nimic de exclus.`}
      </SwitchLine>
    )
  }
  const amount = <Figure>{money(totals.expenseTransfers)}</Figure>
  if (excluded) {
    return (
      <SwitchLine testId="explainer-transfers-line" action={includeBack}>
        <Trans>Cheltuielile sunt arătate fără cele {amount} transferuri către alte bugete. Soldul rămâne pe cifrele întregi.</Trans>
      </SwitchLine>
    )
  }
  const share = shareOf(totals.expenseTransfers, totals.expenses)
  return (
    <SwitchLine testId="explainer-transfers-line" action={<SwitchButton onClick={() => onExcludedChange(true)}>{t`Exclude transferurile`}</SwitchButton>}>
      <Trans>Cheltuielile includ {amount} transferuri către alte bugete ({share}).</Trans>
    </SwitchLine>
  )
}

/** For an entity whose totals include the institutions it funds: the other report's expenses and the switch to it. */
export function ReportTypeLine({ cityHall, detailed, otherExpenses, onSelect, money }: {
  readonly cityHall: boolean
  /** The page shows the detailed report (the entity alone). */
  readonly detailed: boolean
  readonly otherExpenses: OtherReportExpenses
  readonly onSelect: () => void
  readonly money: MoneyFormat
}) {
  const amount = otherExpenses.kind === 'ready' ? <Figure>{money(otherExpenses.value)}</Figure> : <Pulse />
  const known = otherExpenses.kind !== 'unknown'
  if (detailed) {
    return (
      <SwitchLine testId="explainer-report-line" busy={otherExpenses.kind === 'loading'} action={<SwitchButton onClick={onSelect}>{t`Include instituțiile finanțate`}</SwitchButton>}>
        {cityHall ? t`Totalurile arată doar primăria.` : t`Totalurile arată doar instituția.`}
        {known ? <> <Trans>Cu instituțiile pe care le finanțează, cheltuielile sunt {amount}.</Trans></> : null}
      </SwitchLine>
    )
  }
  return (
    <SwitchLine
      testId="explainer-report-line"
      busy={otherExpenses.kind === 'loading'}
      action={<SwitchButton onClick={onSelect}>{cityHall ? t`Arată doar primăria` : t`Arată doar instituția`}</SwitchButton>}
    >
      {cityHall ? t`Totalurile includ primăria și instituțiile pe care le finanțează.` : t`Totalurile includ instituția și instituțiile pe care le finanțează.`}
      {known ? <> {cityHall ? <Trans>Doar primăria a cheltuit {amount}.</Trans> : <Trans>Doar instituția a cheltuit {amount}.</Trans>}</> : null}
    </SwitchLine>
  )
}

/** The long text behind „Citește mai mult": what a transfer is, its two titles, and why the balance stays whole. */
export function TransfersDetail({ totals, filtered, whole, money }: {
  readonly totals: TransferTotals
  /** The balance with the transfers taken from expenses alone, and the balance on the cards; `null` without a balance. */
  readonly filtered: string | null
  readonly whole: string | null
  readonly money: MoneyFormat
}) {
  const current = money(totals.currentTransfers)
  const capital = money(totals.capitalTransfers)
  return (
    <p className="text-sm leading-6 text-muted-foreground" data-testid="explainer-transfers-detail">
      {t`Transferurile sunt bani pe care bugetul îi trece altor bugete publice: titlurile economice 51.01 (curente, ${current}) și 51.02 (de capital, ${capital}). Datele nu spun cine îi primește.`}
      {filtered !== null && whole !== null
        ? <> {t`De aceea soldul rămâne pe cifrele întregi: scăzute doar dintr-o parte, ar da ${filtered} în loc de ${whole}.`}</>
        : null}
    </p>
  )
}

/**
 * The balance card's note while transfers are left out: the balance stays on the full figures, and its marker says why
 * (hover, keyboard focus, or a tap: owner, details in a tooltip, not a click panel).
 */
export function BalanceWholeNote({ filtered, whole }: { readonly filtered: string | null; readonly whole: string | null }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {t`cu transferuri`}
      <TooltipProvider>
        <MarkTip
          tip={
            <>
              <p>{t`Soldul rămâne pe cifrele întregi: transferurile scad doar din cheltuieli, nu și din venituri.`}</p>
              {filtered !== null && whole !== null ? (
                <p className="mt-1.5 tabular-nums text-muted-foreground">
                  {t`Scăzute doar dintr-o parte, ar da ${filtered} în loc de ${whole}: o diferență care nu există în buget.`}
                </p>
              ) : null}
            </>
          }
        >
          <button
            type="button"
            aria-label={t`De ce soldul nu se schimbă`}
            className="-my-1 inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Info className="size-3.5" aria-hidden="true" />
          </button>
        </MarkTip>
      </TooltipProvider>
    </span>
  )
}
