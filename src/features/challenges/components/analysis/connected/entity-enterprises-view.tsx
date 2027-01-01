import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ArrowUpRight } from 'lucide-react'

import {
  figureOf,
  LIST_TALLY_TONE,
  listTallyKey,
  missingFigure,
  sortRows,
  type FigureMeasure,
  type PortfolioRow,
} from '@/features/public-enterprises/lib/authority-portfolio-model'
import { authorityTitle, figureText, listTallyLabel, missingText } from '@/features/public-enterprises/lib/authority-portfolio-text'
import { displayName, enterpriseCount } from '@/features/public-enterprises/lib/hub-format'
import { cn } from '@/lib/utils'
import { useEntityEnterprises, type EnterprisesModel } from './entity-connected-data'
import { formatCount, formatDay, listParts, type Fact, type PageLocale } from './entity-connected-format'
import { Facts, NotRead, PageCard, Pending, StatusMark, TallyBar } from './entity-connected-parts'

/**
 * The entity page's compact „Întreprinderi publice" view: the authority portfolio's counts, ANAF's word on its
 * enterprises, the enterprises by turnover (each linked to its page), and the way to the full analysis on the
 * portfolio page. Counts of enterprises, never money summed across them; each enterprise's figures stay its own.
 */

const LINK = 'underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Rows before „all": a large portfolio (Bucharest: 22) stays short; the rest open in place. */
const LIST_ROWS = 8

/**
 * The authority page's four counts (`figuresOf` in `authority-portfolio-page.tsx`), with its rules: the loss count
 * only where some reported a result, a SEAP count a floor („cel puțin") where SEAP left reads unanswered, and gone
 * where it answered for none.
 */
function enterpriseFacts(model: EnterprisesModel, locale: PageLocale): readonly Fact[] {
  const { figures, rows, portfolio } = model
  const total = rows.length
  const year = portfolio.financialYear
  const span = `${portfolio.seapSpan.from.slice(0, 4)}–${portfolio.seapSpan.to.slice(0, 4)}`
  const seapNote = (unknown: number) => (unknown > 0 ? t`cel puțin; ${span}` : span)
  const netReported = figures.netReported
  return [
    { key: 'filed', value: formatCount(figures.filed, locale), label: t`Cu bilanț pe ${year}`, note: t`din ${total}` },
    ...(netReported > 0 ? [{ key: 'loss', value: formatCount(figures.loss, locale), label: t`Pe pierdere în ${year}`, note: t`din ${netReported} cu rezultat raportat` }] : []),
    ...(figures.buyers > 0 || figures.buyersUnknown < total
      ? [{ key: 'buyers', value: formatCount(figures.buyers, locale), label: t`Cumpără prin SEAP`, note: seapNote(figures.buyersUnknown) }]
      : []),
    ...(figures.directSellers > 0 || figures.directSellersUnknown < total
      ? [{ key: 'sellers', value: formatCount(figures.directSellers, locale), label: t`Vând prin achiziții directe`, note: seapNote(figures.directSellersUnknown) }]
      : []),
  ]
}

export function EntityEnterprisesView({ cui, locale, onMainView }: { readonly cui: string; readonly locale: PageLocale; readonly onMainView: () => void }) {
  const state = useEntityEnterprises(cui)
  if (state.kind === 'loading') {
    return (
      <PageCard>
        <Pending lines={6} className="min-h-64" />
      </PageCard>
    )
  }
  if (state.kind === 'error') {
    return (
      <PageCard>
        <NotRead what={t`Întreprinderile publice`} retry={state.retry} />
      </PageCard>
    )
  }
  // The menu offers the view only where a portfolio exists; a hand-written link to it says so plainly.
  if (state.kind === 'none') {
    return (
      <PageCard>
        <p className="text-sm text-muted-foreground">{t`Instituția nu apare ca autoritate a vreunei întreprinderi publice.`}</p>
        <button type="button" onClick={onMainView} className={cn(LINK, 'mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground sm:min-h-0')}>
          {t`Înapoi la execuția bugetară`}
        </button>
      </PageCard>
    )
  }
  const model = state.data
  const { portfolio } = model
  const authority = authorityTitle(portfolio.authority)
  const authorityCui = portfolio.authority.cui
  const snapshot = formatDay(portfolio.generatedAt, locale)
  return (
    <>
      <PageCard labelledBy="entity-view-enterprises-title">
        <h2 id="entity-view-enterprises-title" className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          {t`Întreprinderi publice`}
        </h2>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
          {t`${enterpriseCount(model.rows.length, locale)} sub ${authority}, același CUI ca instituția.`}
        </p>
        <Facts facts={enterpriseFacts(model, locale)} columns="grid-cols-2 sm:grid-cols-4" className="mt-5" />
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium text-foreground">{t`Starea în lista ANAF`}</p>
          <TallyBar parts={listParts(model)} label={t`Starea în lista ANAF`} locale={locale} />
        </div>
      </PageCard>

      <PageCard labelledBy="entity-view-enterprises-list">
        <h3 id="entity-view-enterprises-list" className="text-base font-semibold text-foreground">
          {t`Întreprinderile, după cifra de afaceri`}
        </h3>
        <EnterpriseList model={model} locale={locale} />
        <div className="mt-5 flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {snapshot ? t`Instantaneul din ${snapshot}.` : null} {t`Fiecare cifră e a întreprinderii ei; nu le adunăm.`}
          </p>
          <Link
            to="/public-enterprises/authorities/$cui"
            params={{ cui: authorityCui }}
            search={locale === 'en' ? { lang: 'en' } : {}}
            preload="intent"
            className={cn(LINK, 'inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-foreground sm:min-h-0')}
          >
            {t`Analiza completă`}
            <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </PageCard>
    </>
  )
}

/**
 * One row per enterprise: name and ANAF's word; turnover; net result; staff. On a phone the name and turnover
 * share the line, the net result sits under the turnover and the staff ride with the status.
 */
function EnterpriseList({ model, locale }: { readonly model: EnterprisesModel; readonly locale: PageLocale }) {
  const [open, setOpen] = useState(false)
  const rows = sortRows(model.rows, 'cifra')
  const year = model.portfolio.financialYear
  const hidden = rows.length - LIST_ROWS
  return (
    <>
      <div className="mt-4 hidden grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_5rem] gap-x-4 border-b border-border/70 pb-2 text-xs text-muted-foreground sm:grid">
        <span>{t`Întreprinderea`}</span>
        <span className="text-right">{t`Cifra de afaceri ${year}`}</span>
        <span className="text-right">{t`Rezultat net`}</span>
        <span className="text-right">{t`Salariați`}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground sm:hidden">{t`Cifra de afaceri și rezultatul net pe ${year}`}</p>
      <ul className="divide-y divide-border/70 border-b border-border/70 sm:border-b-0">
        {rows.map((row, index) => (
          <li
            key={row.enterprise.cui}
            className={cn('grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-3 sm:grid-cols-[minmax(0,1fr)_7.5rem_7.5rem_5rem]', !open && index >= LIST_ROWS && 'hidden')}
          >
            <div className="row-span-2 min-w-0 sm:row-span-1">
              <EnterpriseName row={row} locale={locale} />
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <ListWord row={row} authorityCui={model.portfolio.authority.cui} down={model.down} />
                {figureOf(row.enterprise, 'employees') !== null ? (
                  <span className="sm:hidden">
                    · <Figure row={row} measure="employees" locale={locale} inline /> {t`salariați`}
                  </span>
                ) : null}
              </p>
            </div>
            <div className="text-right text-sm">
              <Figure row={row} measure="turnover" locale={locale} />
            </div>
            <div className="text-right text-xs sm:text-sm">
              <Figure row={row} measure="net" locale={locale} />
            </div>
            <div className="hidden text-right text-sm sm:block">
              <Figure row={row} measure="employees" locale={locale} />
            </div>
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
        >
          {open ? t`Arată mai puține` : t`Toate cele ${formatCount(rows.length, locale)}`}
        </button>
      ) : null}
    </>
  )
}

function EnterpriseName({ row, locale }: { readonly row: PortfolioRow; readonly locale: PageLocale }) {
  const { cui, name } = row.enterprise
  const named = name !== null && name.trim() !== '' && name.trim() !== cui
  return (
    <Link to="/public-enterprises/$cui" params={{ cui }} search={locale === 'en' ? { lang: 'en' } : {}} preload="intent" className={cn(LINK, 'text-sm font-medium text-foreground [overflow-wrap:anywhere]')}>
      {named ? displayName(name) : <span className="text-muted-foreground">{t`Întreprinderea cu CUI ${cui}`}</span>}
    </Link>
  )
}

function ListWord({ row, authorityCui, down }: { readonly row: PortfolioRow; readonly authorityCui: string; readonly down: EnterprisesModel['down'] }) {
  const key = listTallyKey(row, authorityCui, down)
  return <StatusMark tone={LIST_TALLY_TONE[key]}>{listTallyLabel(key)}</StatusMark>
}

/** The year's admitted figure, or why there is none, in words; a loss in the destructive colour. As the authority page's table. */
function Figure({ row, measure, locale, inline = false }: { readonly row: PortfolioRow; readonly measure: FigureMeasure; readonly locale: PageLocale; readonly inline?: boolean }) {
  const value = figureOf(row.enterprise, measure)
  if (value !== null) {
    const loss = measure === 'net' && Number(value) < 0
    return (
      <span className={cn('whitespace-nowrap tabular-nums', !inline && 'font-semibold', loss ? 'text-destructive' : inline ? 'text-muted-foreground' : 'text-foreground')}>
        {figureText(value, measure, locale)}
      </span>
    )
  }
  const implausible = measure === 'employees' ? row.enterprise.financials.implausibleEmployees : null
  if (implausible) return <span className="whitespace-nowrap text-xs text-muted-foreground">{t`neplauzibil (${implausible})`}</span>
  const missing = missingFigure(row.enterprise, measure)
  const text = missingText(missing, measure)
  if (measure !== 'turnover' && (missing.kind === 'never' || missing.kind === 'last')) {
    return (
      <span className="text-xs text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">{text}</span>
      </span>
    )
  }
  return <span className="text-xs text-muted-foreground">{text}</span>
}
