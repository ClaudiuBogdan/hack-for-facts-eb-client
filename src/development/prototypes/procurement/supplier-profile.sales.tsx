import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { contractsCount, countText, directPurchasesCount, institutionsCount, moneyFigure, moneyText, monthText } from '@/features/procurement/lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import { periodYear, type PeriodChoice } from '@/features/procurement/lib/profile-period'
import type { SupplierView } from '@/features/procurement/lib/supplier-model'
import { cn } from '@/lib/utils'
import type { MonthFigure, SupplierTimeline } from './supplier-profile.data'
import { analyticsLinkOf, yearThrough } from './supplier-profile.links'
import { AnalyticsLink, CAPTION_CLASS, CONTRACT_FILL, DIRECT_FILL, EMPTY_CLASS, QUIET_NOTE_CLASS } from './supplier-profile.parts'

/**
 * The firm's sales to the state over time, as one figure with two views.
 *
 * „Pe ani": two panels that share the years and nothing else, as the company
 * profile's chart — direct purchases in lei above (one scale), contract
 * awards as a count below (its own, shorter). A year whose awards are not
 * published is hatched, never drawn as none. A column is a button that makes
 * its year the page's; pointing at it reads the year in a tooltip.
 *
 * „Pe luni": the same direct purchases as a year × month grid, shaded by the
 * money — when in the year the firm sells. Months after SEAP's cutoff are
 * left open, not drawn as a collapse.
 *
 * Both views carry their figures as a table for assistive technology.
 */

export type SalesView = 'ani' | 'luni'

const HATCH = 'bg-[repeating-linear-gradient(135deg,transparent_0_5px,hsl(var(--muted-foreground)/0.35)_5px_6px)]'

interface YearColumn {
  readonly year: number
  readonly value: number | null
  readonly count: number | null
  /** Contract awards counted; null when the year's awards are not published or not read. */
  readonly contracts: number | null
  readonly buyers: number | null
  readonly part: boolean
}

function columnsOf(view: SupplierView, timeline: SupplierTimeline | undefined): readonly YearColumn[] {
  const last = Math.max(view.partYear ?? view.latest, periodYear(view.period) ?? 0)
  const direct = new Map(view.directYears.map((point) => [point.year, point]))
  const contracts = new Map(view.contractYears.map((point) => [point.year, point]))
  const buyers = new Map((timeline?.buyersByYear ?? []).map((point) => [point.year, point.count]))
  return Array.from({ length: Math.max(0, last - DIRECT_COMPARABLE_FROM + 1) }, (_, index) => {
    const year = DIRECT_COMPARABLE_FROM + index
    return {
      year,
      value: direct.get(year)?.value ?? null,
      count: direct.get(year)?.count ?? null,
      contracts: view.contractYearsCovered.has(year) ? (contracts.get(year)?.count ?? 0) : null,
      buyers: buyers.get(year) ?? null,
      part: year > view.latest,
    }
  })
}

export function SalesFigure({
  view,
  timeline,
  mode,
  onChoice,
}: {
  readonly view: SupplierView
  readonly timeline: SupplierTimeline | undefined
  readonly mode: SalesView
  readonly onChoice: (choice: PeriodChoice) => void
}) {
  const columns = columnsOf(view, timeline)
  const hasDirect = columns.some((column) => (column.value ?? 0) > 0 || (column.count ?? 0) > 0)
  const hasContracts = columns.some((column) => (column.contracts ?? 0) > 0)
  if (!hasDirect && !hasContracts) {
    return <p className={EMPTY_CLASS}>{view.contractsUnavailable ? t`Nicio achiziție directă din ${DIRECT_COMPARABLE_FROM} încoace.` : t`Nicio vânzare către stat din ${DIRECT_COMPARABLE_FROM} încoace.`}</p>
  }
  if (mode === 'luni' && hasDirect) return <MonthsGrid view={view} months={timeline?.months} />
  return <YearsChart view={view} columns={columns} hasDirect={hasDirect} onChoice={onChoice} />
}

export function SalesToggle({ value, onChange }: { readonly value: SalesView; readonly onChange: (value: SalesView) => void }) {
  return (
    <IndicatorToggle
      label={t`Arată`}
      options={[
        { key: 'ani', label: t`Pe ani` },
        { key: 'luni', label: t`Pe luni` },
      ]}
      value={value}
      onChange={onChange}
    />
  )
}

// ───────────────────────────────────────────────────────────── years ──

function YearsChart({ view, columns, hasDirect, onChoice }: { readonly view: SupplierView; readonly columns: readonly YearColumn[]; readonly hasDirect: boolean; readonly onChoice: (choice: PeriodChoice) => void }) {
  const [active, setActive] = useState<number | null>(null)
  const picked = periodYear(view.period)
  const max = Math.max(1, ...columns.map((column) => column.value ?? 0))
  const contractMax = Math.max(1, ...columns.map((column) => column.contracts ?? 0))
  const contractsKnown = columns.some((column) => column.contracts !== null)
  // Why a year has no award count: before the floor its awards are not published; a read that failed, is off or still runs left them unread.
  const awardsRead = view.awardsState === 'ready' || view.awardsState === 'before-floor'
  const unknownText = awardsRead ? t`contracte nepublicate pentru acest an` : view.awardsState === 'pending' ? t`contractele se încarcă` : t`contractele nu pot fi citite acum`
  const unknownShort = awardsRead ? t`contracte nepublicate` : t`contracte necitite`
  const shown = active === null ? null : (columns.find((column) => column.year === active) ?? null)
  const shownIndex = shown ? columns.indexOf(shown) : -1
  const partThrough = view.cutoff.direct
  // The tooltip hangs from its column: from the left edge in the first third, the right edge in the last, centred between.
  const third = columns.length / 3
  const tipSide = shownIndex < third ? 'left' : shownIndex >= columns.length - third ? 'right' : 'centre'
  const tipStyle =
    tipSide === 'left'
      ? { left: `${(shownIndex / columns.length) * 100}%` }
      : tipSide === 'right'
        ? { right: `${((columns.length - shownIndex - 1) / columns.length) * 100}%` }
        : { left: `${((shownIndex + 0.5) / columns.length) * 100}%` }
  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs text-muted-foreground">
        {hasDirect ? (
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-[1px]', DIRECT_FILL)} aria-hidden="true" />
            {t`Achiziții directe, lei fără TVA`}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1.5">
          <span className={cn('size-2 rounded-[1px]', CONTRACT_FILL)} aria-hidden="true" />
          {t`Contracte câștigate, număr`}
        </span>
        {columns.some((column) => column.contracts === null) && contractsKnown ? (
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-[1px] border border-border', HATCH)} aria-hidden="true" />
            {unknownShort}
          </span>
        ) : null}
      </figcaption>
      <div className="relative mt-4" onPointerLeave={() => setActive(null)}>
        {shown ? (
          <div
            role="status"
            className={cn('pointer-events-none absolute top-0 z-10 w-max max-w-[min(18rem,80vw)] rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md', tipSide === 'centre' && '-translate-x-1/2')}
            style={tipStyle}
          >
            <p className="font-semibold tabular-nums">
              {shown.year}
              {shown.part && partThrough ? <span className="font-normal text-muted-foreground"> · {t`până în ${monthText(partThrough)}`}</span> : null}
            </p>
            {hasDirect ? (
              <p className="mt-1 tabular-nums">
                <span className={cn('mr-1.5 inline-block size-2 rounded-[1px] align-baseline', DIRECT_FILL)} aria-hidden="true" />
                {shown.value !== null ? moneyText(shown.value) : t`fără valoare publicată`}
                {shown.count ? <span className="text-muted-foreground"> · {directPurchasesCount(shown.count)}</span> : null}
              </p>
            ) : null}
            <p className="mt-0.5 tabular-nums">
              <span className={cn('mr-1.5 inline-block size-2 rounded-[1px] align-baseline', CONTRACT_FILL)} aria-hidden="true" />
              {shown.contracts !== null ? contractsCount(shown.contracts) : unknownText}
            </p>
            {shown.buyers !== null ? <p className="mt-0.5 tabular-nums text-muted-foreground">{t`${institutionsCount(shown.buyers)} au cumpărat direct`}</p> : null}
          </div>
        ) : null}
        <div className="flex gap-1 sm:gap-2">
          {columns.map((column) => {
            const isPicked = column.year === picked
            const isActive = column.year === active
            const height = column.value ? Math.max((column.value / max) * 86, 1) : 0
            const contractHeight = column.contracts ? Math.max((column.contracts / contractMax) * 70, 6) : 0
            const label = [
              String(column.year),
              column.value !== null ? moneyText(column.value) : null,
              column.count ? directPurchasesCount(column.count) : null,
              column.contracts !== null ? contractsCount(column.contracts) : unknownShort,
            ]
              .filter(Boolean)
              .join(', ')
            return (
              <button
                key={column.year}
                type="button"
                aria-pressed={isPicked}
                aria-label={label}
                onClick={() => onChoice(column.year)}
                onPointerEnter={() => setActive(column.year)}
                onFocus={() => setActive(column.year)}
                onBlur={() => setActive(null)}
                className="group flex min-w-0 flex-1 flex-col rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {hasDirect ? (
                  <span className="flex h-44 w-full flex-col items-center justify-end border-b sm:h-56">
                    <span className={cn('mb-1 whitespace-nowrap text-[0.6875rem] leading-none tabular-nums', isPicked || isActive ? 'font-semibold text-foreground' : column.value === max ? 'text-muted-foreground' : 'hidden text-muted-foreground sm:block')}>
                      {column.value ? moneyFigure(column.value) : ''}
                    </span>
                    <span
                      className={cn(
                        'block w-full rounded-t-sm transition-colors motion-reduce:transition-none',
                        height === 0
                          ? ''
                          : column.part
                          ? 'border border-b-0 border-dashed border-primary bg-primary/15'
                          : isPicked
                            ? DIRECT_FILL
                            : picked === null
                              ? 'bg-primary/60 group-hover:bg-primary'
                              : 'bg-primary/25 group-hover:bg-primary/50',
                        column.part && isPicked && 'bg-primary/40',
                      )}
                      style={{ height: `${height}%` }}
                    />
                  </span>
                ) : null}
                <span className={cn('flex h-16 w-full flex-col items-center justify-end border-b', hasDirect && 'mt-2')}>
                  {column.contracts === null ? (
                    contractsKnown ? <span className={cn('block h-full w-full border border-b-0 border-dashed border-border', HATCH)} /> : null
                  ) : (
                    <>
                      <span className={cn('mb-0.5 text-[0.6875rem] leading-none tabular-nums', isPicked || isActive ? 'font-semibold text-foreground' : column.contracts === contractMax ? 'text-muted-foreground' : 'hidden text-muted-foreground sm:block')}>
                        {column.contracts > 0 ? countText(column.contracts) : ''}
                      </span>
                      <span className={cn('block w-1/2 rounded-t-sm', CONTRACT_FILL, !isPicked && picked !== null && 'opacity-45 group-hover:opacity-80')} style={{ height: `${contractHeight}%` }} />
                    </>
                  )}
                </span>
                <span className={cn('mt-1.5 block w-full text-center text-[0.6875rem] tabular-nums', isPicked ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                  <span className="sm:hidden">’{String(column.year).slice(2)}</span>
                  <span className="hidden sm:inline">{column.year}</span>
                  {column.part ? <span className="ml-px inline-block size-1 rounded-full bg-current align-middle opacity-70" aria-hidden="true" /> : null}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      {view.partYear !== null ? (
        <p className={cn('mt-3 inline-flex items-center gap-1.5', QUIET_NOTE_CLASS)}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-muted-foreground/70" />
          {partThrough ? t`${view.partYear}: an în curs, până în ${monthText(partThrough)}` : t`${view.partYear}: an în curs, date incomplete`}
        </p>
      ) : null}
      <table className="sr-only">
        <caption>{t`Vânzările firmei către stat, pe ani`}</caption>
        <thead>
          <tr>
            <th scope="col">{t`An`}</th>
            <th scope="col">{t`Achiziții directe, lei fără TVA`}</th>
            <th scope="col">{t`Achiziții directe, număr`}</th>
            <th scope="col">{t`Contracte câștigate`}</th>
            <th scope="col">{t`Instituții cliente`}</th>
          </tr>
        </thead>
        <tbody>
          {columns.map((column) => (
            <tr key={column.year}>
              <th scope="row">{column.year}</th>
              <td>{column.value !== null ? moneyText(column.value) : '—'}</td>
              <td>{column.count !== null ? countText(column.count) : '—'}</td>
              <td>{column.contracts !== null ? countText(column.contracts) : unknownShort}</td>
              <td>{column.buyers !== null ? countText(column.buyers) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

// ──────────────────────────────────────────────────────────── months ──

const SHADES = ['bg-primary/15', 'bg-primary/30', 'bg-primary/50', 'bg-primary/75', 'bg-primary'] as const

/** Five even steps of the fullest month: a month twice as dark sold about twice as much. */
function shadeOf(value: number, max: number): string {
  return SHADES[Math.min(SHADES.length - 1, Math.floor((value / max) * SHADES.length))] ?? SHADES[0]
}

function MonthsGrid({ view, months }: { readonly view: SupplierView; readonly months: readonly MonthFigure[] | undefined }) {
  const { i18n } = useLingui()
  const [active, setActive] = useState<string | null>(null)
  if (!months) {
    return (
      <div className="space-y-1.5" aria-busy="true" aria-label={t`Se încarcă lunile`}>
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="h-7 animate-pulse bg-muted/70" />
        ))}
      </div>
    )
  }
  const cutoff = view.cutoff.direct
  const byMonth = new Map(months.map((point) => [point.month, point]))
  const lastYear = view.partYear ?? view.latest
  const years = Array.from({ length: lastYear - DIRECT_COMPARABLE_FROM + 1 }, (_, index) => lastYear - index)
  // Months past SEAP's cutoff are the feed thinning out: left open, and out of the scale.
  const closed = (month: string) => cutoff === null || month <= cutoff
  const known = months.filter((point) => closed(point.month) && (point.value ?? 0) > 0)
  const max = Math.max(1, ...known.map((point) => point.value ?? 0))
  const peak = known.reduce<MonthFigure | null>((top, point) => (top === null || (point.value ?? 0) > (top.value ?? 0) ? point : top), null)
  const narrow = new Intl.DateTimeFormat(i18n.locale === 'en' ? 'en' : 'ro', { month: 'narrow', timeZone: 'UTC' })
  const initials = Array.from({ length: 12 }, (_, index) => narrow.format(new Date(Date.UTC(2024, index, 1))).toLocaleUpperCase('ro-RO'))
  const read = active ? (byMonth.get(active) ?? { month: active, value: null, count: null }) : null
  const readout = read
    ? [monthText(read.month), !closed(read.month) ? t`date incomplete` : read.value ? moneyText(read.value) : t`nicio achiziție directă cu valoare`, closed(read.month) && read.count ? directPurchasesCount(read.count) : null].filter(Boolean).join(' · ')
    : peak
      ? t`Luna cea mai mare: ${monthText(peak.month)} · ${moneyText(peak.value ?? 0)}`
      : ''
  const inPeriod = (month: string) => view.period.kind === 'recent' && view.period.through !== null && month >= view.period.from && month <= view.period.through
  return (
    <figure>
      <figcaption className="flex min-h-10 flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <span className={CAPTION_CLASS}>{t`Achiziții directe pe luni, lei fără TVA`}</span>
        <span className="text-sm tabular-nums text-muted-foreground" role="status">
          {readout}
        </span>
      </figcaption>
      <div className="mt-3 overflow-x-auto" onPointerLeave={() => setActive(null)}>
        <table className="w-full min-w-[19rem] border-separate border-spacing-[3px] text-xs tabular-nums">
          <caption className="sr-only">{t`Achizițiile directe de la firmă, pe ani și luni, lei fără TVA`}</caption>
          <thead>
            <tr>
              <th scope="col" className="w-10 text-left font-normal text-muted-foreground">
                <span className="sr-only">{t`An`}</span>
              </th>
              {initials.map((initial, index) => (
                <th key={index} scope="col" className="pb-1 text-center font-normal text-muted-foreground">
                  <span aria-hidden="true">{initial}</span>
                  <span className="sr-only">{monthText(`2024-${String(index + 1).padStart(2, '0')}`).replace(/\s*2024$/u, '')}</span>
                </th>
              ))}
              <th scope="col" className="hidden w-24 pl-3 text-right font-normal text-muted-foreground sm:table-cell">
                {t`Total`}
              </th>
            </tr>
          </thead>
          <tbody>
            {years.map((year) => {
              const row = Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`)
              const total = row.reduce((sum, month) => sum + (closed(month) ? (byMonth.get(month)?.value ?? 0) : 0), 0)
              return (
                <tr key={year}>
                  <th scope="row" className={cn('pr-2 text-left font-normal', year === periodYear(view.period) ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                    {/* The year opens its months in the analysis; the cells stay the chart's own readout. */}
                    <AnalyticsLink
                      search={total > 0 ? analyticsLinkOf({ tip: 'directe', furnizor: view.cui, period: yearThrough(year, view.cutoff.direct), dupa: 'luna' }) : null}
                      hint={t`achizițiile directe de la firmă din ${year}, lună de lună, în analiză`}
                      kind="month-grid-year"
                      className="rounded-[1px] underline decoration-border underline-offset-4 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {year}
                    </AnalyticsLink>
                  </th>
                  {row.map((month) => {
                    const value = byMonth.get(month)?.value ?? null
                    const open = !closed(month)
                    return (
                      <td
                        key={month}
                        onPointerEnter={() => setActive(month)}
                        onClick={() => setActive(month)}
                        className={cn(
                          'h-7 min-w-5 rounded-[2px] text-center align-middle',
                          open ? (month <= `${lastYear}-12` && byMonth.has(month) ? cn('border border-dashed border-border', HATCH) : '') : value ? shadeOf(value, max) : 'text-muted-foreground/60',
                          active === month && 'outline outline-2 outline-offset-1 outline-foreground',
                          inPeriod(month) && active !== month && 'outline outline-1 outline-foreground/70',
                        )}
                      >
                        {!open && !value ? <span aria-hidden="true">·</span> : null}
                        <span className="sr-only">{open ? t`date incomplete` : value ? moneyText(value) : t`nimic`}</span>
                      </td>
                    )
                  })}
                  <td className="hidden pl-3 text-right text-foreground sm:table-cell">{total > 0 ? moneyText(total) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className={cn('mt-3 flex flex-wrap items-center gap-x-4 gap-y-1', QUIET_NOTE_CLASS)}>
        <span className="inline-flex items-center gap-1.5">
          {t`mai puțin`}
          {SHADES.map((shade) => (
            <span key={shade} className={cn('size-3 rounded-[2px]', shade)} aria-hidden="true" />
          ))}
          {t`mai mult`}
        </span>
        {cutoff ? (
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-3 rounded-[2px] border border-dashed border-border', HATCH)} aria-hidden="true" />
            {t`după ${monthText(cutoff)}: date incomplete`}
          </span>
        ) : null}
        {view.period.kind === 'recent' ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-[2px] outline outline-1 outline-foreground/70" aria-hidden="true" />
            {t`ultimele 12 luni`}
          </span>
        ) : null}
      </p>
    </figure>
  )
}
