import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { cn } from '@/lib/utils'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { contractsCount, countText, directPurchasesCount, moneyFigure, moneyText, monthText, percentText } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import type { ProfilePeriod } from '../../lib/profile-period'
import type { MonthFigure, Seasonality } from '../../lib/supplier-model'
import { AnalyticsLink, CAPTION_CLASS, CONTRACT_FILL, DIRECT_FILL, QUIET_NOTE_CLASS } from '../supplier/supplier-parts'
import { MarkTip, TipLines } from './mark-tip'
import { OldPortalNote } from './old-portal-note'
import { useGridStops } from './use-grid-stops'

/**
 * A profile's purchases over time, shared by the supplier and the institution
 * pages, each giving its own words:
 *
 * - `YearsChart` („Pe ani"): two panels that share the years and nothing else
 *   — direct purchases in lei above (one scale), contract awards as a count
 *   below (its own, shorter). A year whose awards are not published, or whose
 *   direct purchases are not (before 2018), is hatched, never drawn as none.
 *   A column is a button that makes its year the page's; pointing at it,
 *   focusing it or tapping it reads the year in a tooltip.
 * - `MonthsGrid` („Pe luni"): the direct purchases since 2018 as a year ×
 *   month grid, shaded by the money. Months after SEAP's cutoff are left
 *   open, not drawn as a collapse.
 * - `SeasonChart`: the typical year, each month's share of a year's money,
 *   averaged over the complete years.
 * - `CountByYear`: a distinct count per year (institutions, firms), one bar a
 *   year with its figure above it.
 *
 * Each carries its figures as a table or a list for assistive technology.
 */

export type TimeView = 'ani' | 'luni'

export const HATCH = 'bg-[repeating-linear-gradient(135deg,transparent_0_5px,hsl(var(--muted-foreground)/0.35)_5px_6px)]'

export function TimeToggle({ value, onChange }: { readonly value: TimeView; readonly onChange: (value: TimeView) => void }) {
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

export interface YearColumn {
  readonly year: number
  /** Direct purchases' money; null for none, none published, or a year before 2018. */
  readonly value: number | null
  readonly count: number | null
  /** Contract awards counted; null when the year's awards are not published or not read. */
  readonly contracts: number | null
  /** The year's distinct parties (the firm's institutions, the institution's firms); null when unknown. */
  readonly parties: number | null
  /** The year in progress. */
  readonly part: boolean
  /** Whether the year's direct purchases are published (2018 on): an earlier column is hatched, never drawn as none. */
  readonly published: boolean
}

/** The page's own words for the chart. */
export interface YearsChartText {
  /** The contract panel's legend: „Contracte câștigate, număr". */
  readonly contractsLegend: string
  /** The table's column for the contract awards. */
  readonly contractsHead: string
  /** Why a year has no award count, in the tooltip. */
  readonly unknownText: string
  /** The same, short: the legend, the column's name, the table. */
  readonly unknownShort: string
  /** The table's column for the parties. */
  readonly partiesHead: string
  /** The tooltip's line for the parties: „12 instituții au cumpărat direct". */
  readonly partiesTip: (count: number) => string
  /** The table's caption. */
  readonly caption: string
}

/** Past this many columns the year labels and the figures thin out on narrow screens. */
const CROWDED_COLUMNS = 10

export function YearsChart({
  columns,
  picked,
  hasDirect,
  partYear,
  through,
  text,
  partComputed = false,
  allComputed = false,
  onChoice,
}: {
  readonly columns: readonly YearColumn[]
  /** The page's year; null for the last twelve months. */
  readonly picked: number | null
  readonly hasDirect: boolean
  readonly partYear: number | null
  /** The year in progress's last month (SEAP's cutoff). */
  readonly through: string | null
  readonly text: YearsChartText
  /** The year in progress's bar is the page's own sum of the months published, said so under the chart. */
  readonly partComputed?: boolean
  /** Every year's bar is the page's own sum of the months published (the supplier page): one note says so for the chart. */
  readonly allComputed?: boolean
  readonly onChoice: (year: number) => void
}) {
  const max = Math.max(1, ...columns.map((column) => column.value ?? 0))
  // Under `sm` a column is narrower than its figure („875,9 mil."): the picked year's is printed, and the largest year's only
  // when it does not stand beside it, so two figures never run into each other. Every figure is in the column's tooltip.
  const pickedIndex = columns.findIndex((column) => column.year === picked)
  const maxIndex = columns.findIndex((column) => column.value === max)
  const contractMax = Math.max(1, ...columns.map((column) => column.contracts ?? 0))
  const contractsKnown = columns.some((column) => column.contracts !== null)
  const before = columns.some((column) => !column.published)
  // Past ten years the labels thin out too: every second one, counted from the newest.
  const crowded = columns.length > CROWDED_COLUMNS
  const narrow = crowded ? 'hidden xl:block' : 'hidden sm:block'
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
          {text.contractsLegend}
        </span>
        {columns.some((column) => column.contracts === null) && contractsKnown ? (
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-[1px] border border-border', HATCH)} aria-hidden="true" />
            {text.unknownShort}
          </span>
        ) : null}
        {before && hasDirect ? (
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-2 rounded-[1px] border border-border', HATCH)} aria-hidden="true" />
            {t`achiziții directe nepublicate (înainte de ${DIRECT_COMPARABLE_FROM})`}
          </span>
        ) : null}
      </figcaption>
      <div className="mt-4">
        <div className="flex gap-1 sm:gap-2">
          {columns.map((column, index) => {
            const isPicked = column.year === picked
            const height = column.value ? Math.max((column.value / max) * 86, 1) : 0
            const contractHeight = column.contracts ? Math.max((column.contracts / contractMax) * 70, 6) : 0
            // A year with no figure is unknown money, never zero purchases.
            const directText = !column.published ? t`achiziții directe nepublicate` : column.value !== null ? moneyText(column.value) : t`fără valoare publicată`
            const label = [
              String(column.year),
              !column.published ? directText : column.value !== null ? moneyText(column.value) : null,
              column.count ? directPurchasesCount(column.count) : null,
              column.contracts !== null ? contractsCount(column.contracts) : text.unknownShort,
            ]
              .filter(Boolean)
              .join(', ')
            // Both series of the year in one tooltip, the figure first and its series after.
            const tip = (
              <>
                <p className="font-semibold tabular-nums">
                  {column.year}
                  {column.part && through ? <span className="font-normal text-muted-foreground"> · {t`până în ${monthText(through)}`}</span> : null}
                </p>
                {hasDirect ? (
                  <p className="mt-1 tabular-nums">
                    <span className={cn('mr-1.5 inline-block size-2 rounded-[1px] align-baseline', DIRECT_FILL)} aria-hidden="true" />
                    <span className={cn(column.published && 'font-semibold')}>{directText}</span>
                    {column.count ? <span className="text-muted-foreground"> · {directPurchasesCount(column.count)}</span> : null}
                  </p>
                ) : null}
                {column.count ? <OldPortalNote from={String(column.year)} className="mt-0.5" /> : null}
                <p className="mt-0.5 tabular-nums">
                  <span className={cn('mr-1.5 inline-block size-2 rounded-[1px] align-baseline', CONTRACT_FILL)} aria-hidden="true" />
                  {column.contracts !== null ? <span className="font-semibold">{contractsCount(column.contracts)}</span> : text.unknownText}
                </p>
                {column.parties !== null ? <p className="mt-0.5 tabular-nums text-muted-foreground">{text.partiesTip(column.parties)}</p> : null}
              </>
            )
            const yearShown = !crowded || isPicked || (columns.length - 1 - index) % 2 === 0
            return (
              <MarkTip key={column.year} tip={tip}>
                <button
                  type="button"
                  aria-pressed={isPicked}
                  aria-label={label}
                  onClick={() => onChoice(column.year)}
                  className="group flex min-w-0 flex-1 flex-col rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {hasDirect ? (
                    <span className="flex h-44 w-full flex-col items-center justify-end border-b sm:h-56">
                      {column.published ? (
                        <>
                          <span
                            className={cn(
                              'mb-1 whitespace-nowrap text-[0.6875rem] leading-none tabular-nums',
                              isPicked
                                ? 'font-semibold text-foreground'
                                : cn(
                                    'text-muted-foreground group-hover:font-semibold group-hover:text-foreground group-focus-visible:font-semibold group-focus-visible:text-foreground',
                                    !(index === maxIndex && (pickedIndex < 0 || Math.abs(index - pickedIndex) > 1)) && narrow,
                                  ),
                            )}
                          >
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
                        </>
                      ) : (
                        <span className={cn('block h-full w-full border border-b-0 border-dashed border-border', HATCH)} />
                      )}
                    </span>
                  ) : null}
                  <span className={cn('flex h-16 w-full flex-col items-center justify-end border-b', hasDirect && 'mt-2')}>
                    {column.contracts === null ? (
                      contractsKnown ? (
                        <span className={cn('block h-full w-full border border-b-0 border-dashed border-border', HATCH)} />
                      ) : null
                    ) : (
                      <>
                        <span
                          className={cn(
                            'mb-0.5 text-[0.6875rem] leading-none tabular-nums',
                            isPicked
                              ? 'font-semibold text-foreground'
                              : cn(
                                  'text-muted-foreground group-hover:font-semibold group-hover:text-foreground group-focus-visible:font-semibold group-focus-visible:text-foreground',
                                  column.contracts !== contractMax && narrow,
                                ),
                          )}
                        >
                          {column.contracts > 0 ? countText(column.contracts) : ''}
                        </span>
                        <span
                          className={cn('block w-1/2 rounded-t-sm', CONTRACT_FILL, !isPicked && picked !== null && 'opacity-45 group-hover:opacity-80')}
                          style={{ height: `${contractHeight}%` }}
                        />
                      </>
                    )}
                  </span>
                  <span className={cn('mt-1.5 block w-full text-center text-[0.6875rem] tabular-nums', isPicked ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                    <span className={cn(crowded ? 'lg:hidden' : 'sm:hidden', !yearShown && 'invisible')}>’{String(column.year).slice(2)}</span>
                    <span className={cn('hidden', crowded ? 'lg:inline' : 'sm:inline')}>{column.year}</span>
                    {column.part ? <span className="ml-px inline-block size-1 rounded-full bg-current align-middle opacity-70" aria-hidden="true" /> : null}
                  </span>
                </button>
              </MarkTip>
            )
          })}
        </div>
      </div>
      {partYear !== null ? (
        <p className={cn('mt-3 inline-flex items-center gap-1.5', QUIET_NOTE_CLASS)}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-muted-foreground/70" />
          {!through
            ? t`${partYear}: an în curs, date incomplete`
            : partComputed && !allComputed
              ? t`${partYear}: an în curs, până în ${monthText(through)}, calculat de Transparenta.eu din lunile publicate`
              : t`${partYear}: an în curs, până în ${monthText(through)}`}
        </p>
      ) : null}
      {allComputed ? <p className={cn('mt-1', QUIET_NOTE_CLASS)}>{t`Achizițiile directe pe ani: sume calculate de Transparenta.eu din lunile publicate.`}</p> : null}
      {/* The table is wider than a phone: `sr-only` on a table does not narrow it, so it sits in a clipped box of its own
          and never widens the page (the entity page's column does not clip it as the profile pages' roots do). */}
      <div className="sr-only">
        <table>
          <caption>{text.caption}</caption>
          <thead>
            <tr>
              <th scope="col">{t`An`}</th>
              <th scope="col">{t`Achiziții directe, lei fără TVA`}</th>
              <th scope="col">{t`Achiziții directe, număr`}</th>
              <th scope="col">{text.contractsHead}</th>
              <th scope="col">{text.partiesHead}</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((column) => (
              <tr key={column.year}>
                <th scope="row">{column.year}</th>
                <td>{!column.published ? t`nepublicate` : column.value !== null ? moneyText(column.value) : '—'}</td>
                <td>{!column.published ? t`nepublicate` : column.count !== null ? countText(column.count) : '—'}</td>
                <td>{column.contracts !== null ? countText(column.contracts) : text.unknownShort}</td>
                <td>{column.parties !== null ? countText(column.parties) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

// ──────────────────────────────────────────────────────────── months ──

const SHADES = ['bg-primary/15', 'bg-primary/30', 'bg-primary/50', 'bg-primary/75', 'bg-primary'] as const

/** Five even steps of the fullest month: a month twice as dark holds about twice the money. */
function shadeOf(value: number, max: number): string {
  return SHADES[Math.min(SHADES.length - 1, Math.floor((value / max) * SHADES.length))] ?? SHADES[0]
}

/** The months' names as the page writes them everywhere (the same on the server and in the browser). */
function monthNamesOf(): readonly string[] {
  return Array.from({ length: 12 }, (_, index) => monthText(`2024-${String(index + 1).padStart(2, '0')}`).replace(/\s*2024$/u, ''))
}

export function MonthsGrid({
  months,
  cutoff,
  lastYear,
  picked,
  period,
  caption,
  yearLink,
  yearHint,
}: {
  /** The direct purchases per month since 2018. */
  readonly months: readonly MonthFigure[]
  /** SEAP's cutoff: the months after it are left open. */
  readonly cutoff: string | null
  /** The newest row: the year in progress, or the last complete year. */
  readonly lastYear: number
  /** The page's year; null for the last twelve months. */
  readonly picked: number | null
  /** The page's period: the last twelve months' cells are outlined. */
  readonly period: Pick<ProfilePeriod, 'kind' | 'from' | 'through'>
  /** The table's caption. */
  readonly caption: string
  /** A row's year in the analysis, by month; null for no link. */
  readonly yearLink: (year: number) => AnalyticsUrlSearch | null
  readonly yearHint: (year: number) => string
}) {
  const byMonth = new Map(months.map((point) => [point.month, point]))
  const years = Array.from({ length: Math.max(0, lastYear - DIRECT_COMPARABLE_FROM + 1) }, (_, index) => lastYear - index)
  // Months past SEAP's cutoff are the feed thinning out: left open, and out of the scale.
  const closed = (month: string) => cutoff === null || month <= cutoff
  const known = months.filter((point) => closed(point.month) && (point.value ?? 0) > 0)
  const max = Math.max(1, ...known.map((point) => point.value ?? 0))
  const peak = known.reduce<MonthFigure | null>((top, point) => (top === null || (point.value ?? 0) > (top.value ?? 0) ? point : top), null)
  // The grid's heads are the months' initials.
  const monthNames = monthNamesOf()
  // One tab stop for the grid, on its largest month and then on the month last focused (kept by the month itself, whatever
  // years the grid shows later); the arrow keys move between the months.
  const shows = (month: string) => years.includes(Number(month.slice(0, 4)))
  const stops = useGridStops(peak && shows(peak.month) ? peak.month : `${lastYear}-01`, shows)
  const inPeriod = (month: string) => period.kind === 'recent' && period.through !== null && month >= period.from && month <= period.through
  return (
    <figure>
      <figcaption className="flex min-h-10 flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <span className={CAPTION_CLASS}>{t`Achiziții directe pe luni, lei fără TVA`}</span>
        {peak ? <span className="text-sm tabular-nums text-muted-foreground">{t`Luna cea mai mare: ${monthText(peak.month)} · ${moneyText(peak.value ?? 0)}`}</span> : null}
      </figcaption>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[19rem] border-collapse text-xs tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className="w-10 text-left font-normal text-muted-foreground">
                <span className="sr-only">{t`An`}</span>
              </th>
              {monthNames.map((name) => (
                <th key={name} scope="col" className="pb-1 text-center font-normal text-muted-foreground">
                  <span aria-hidden="true">{name.slice(0, 1).toLocaleUpperCase('ro-RO')}</span>
                  <span className="sr-only">{name}</span>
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
                  <th scope="row" className={cn('pr-2 text-left font-normal', year === picked ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                    {/* The year opens its months in the analysis; the cells stay the chart's own readout. */}
                    <AnalyticsLink
                      search={total > 0 ? yearLink(year) : null}
                      hint={yearHint(year)}
                      kind="month-grid-year"
                      className="rounded-[1px] underline decoration-border underline-offset-4 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {year}
                    </AnalyticsLink>
                  </th>
                  {row.map((month) => {
                    const point = byMonth.get(month)
                    const value = point?.value ?? null
                    const open = !closed(month)
                    const text = open ? t`date incomplete` : value ? moneyText(value) : t`nicio achiziție directă cu valoare`
                    return (
                      <td key={month} className="p-0">
                        <MarkTip
                          tip={
                            <TipLines value={text} label={monthText(month)}>
                              {!open && point?.count ? (
                                <>
                                  <p className="tabular-nums text-muted-foreground">{directPurchasesCount(point.count)}</p>
                                  <OldPortalNote from={month} className="mt-0.5" />
                                </>
                              ) : null}
                            </TipLines>
                          }
                        >
                          {/* The button is the whole cell, the gap around the square included: nothing between two months is dead to the pointer. */}
                          <button type="button" aria-label={`${monthText(month)}: ${text}`} {...stops(month)} className="group block w-full min-w-5 p-[1.5px] outline-none">
                            <span
                              aria-hidden="true"
                              className={cn(
                                'flex h-7 items-center justify-center rounded-[2px] group-hover:outline group-hover:outline-2 group-hover:outline-foreground group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-foreground group-data-[state$=open]:outline group-data-[state$=open]:outline-2 group-data-[state$=open]:outline-foreground',
                                open
                                  ? month <= `${lastYear}-12` && byMonth.has(month)
                                    ? cn('border border-dashed border-border', HATCH)
                                    : ''
                                  : value
                                    ? shadeOf(value, max)
                                    : 'text-muted-foreground/60',
                                inPeriod(month) && 'outline outline-1 outline-foreground/70',
                              )}
                            >
                              {!open && !value ? '·' : null}
                            </span>
                          </button>
                        </MarkTip>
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
        {period.kind === 'recent' ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-[2px] outline outline-1 outline-foreground/70" aria-hidden="true" />
            {t`ultimele 12 luni`}
          </span>
        ) : null}
      </p>
    </figure>
  )
}

// ───────────────────────────────────────────────────── the typical year ──

/**
 * The typical year: twelve bars on one scale (a month's share of a year's direct-purchase money, the mean of the
 * complete years), the largest month in the full tone. Each bar says its month and share in a tooltip, and as its name.
 */
export function SeasonChart({ season, caption, note }: { readonly season: Seasonality; readonly caption: string; readonly note: (span: string) => string }) {
  const names = monthNamesOf()
  const max = Math.max(...season.shares, 0.0001)
  const span = `${season.years[0]}–${season.years[season.years.length - 1]}`
  const peakShare = percentText(season.shares[season.peak] ?? 0, 0)
  const peakMonth = names[season.peak] ?? ''
  return (
    <figure className="mt-10 max-w-3xl">
      <figcaption className="flex min-h-10 flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <span className={CAPTION_CLASS}>{caption}</span>
        <span className="text-sm tabular-nums text-muted-foreground">{t`Luna cea mai mare: ${peakMonth}, ${peakShare} din an`}</span>
      </figcaption>
      <ol className="mt-3 flex h-32 items-end border-b">
        {season.shares.map((value, index) => {
          const month = names[index] ?? ''
          const share = percentText(value, 0)
          return (
            <li key={index} className="h-full min-w-0 flex-1">
              <MarkTip tip={<TipLines value={t`${share} din an`} label={month} />}>
                {/* The whole column is the target, not only the bar: a small month is as easy to point at as the largest. */}
                <button type="button" aria-label={t`${month}: ${share} din an`} className="group flex h-full w-full items-end px-0.5 outline-none sm:px-[3px]">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'block w-full rounded-t-sm transition-colors group-hover:bg-primary/70 group-focus-visible:ring-2 group-focus-visible:ring-ring group-data-[state$=open]:bg-primary/70 motion-reduce:transition-none',
                      index === season.peak ? 'bg-primary group-hover:bg-primary group-data-[state$=open]:bg-primary' : 'bg-primary/40',
                    )}
                    style={{ height: `${Math.max((value / max) * 100, value > 0 ? 2 : 0).toFixed(1)}%` }}
                  />
                </button>
              </MarkTip>
            </li>
          )
        })}
      </ol>
      <div className="mt-1.5 flex text-[0.6875rem] text-muted-foreground" aria-hidden="true">
        {names.map((name, index) => (
          <span key={name} className={cn('min-w-0 flex-1 text-center', index === season.peak && 'font-semibold text-foreground')}>
            {name.slice(0, 1).toLocaleUpperCase('ro-RO')}
          </span>
        ))}
      </div>
      <p className={cn('mt-2', QUIET_NOTE_CLASS)}>{note(span)}</p>
    </figure>
  )
}

// ──────────────────────────────────────────────────── a count by year ──

/**
 * A distinct count per year — the institutions that bought from a firm, the firms an institution bought from — one bar
 * a year, its figure above it; the year in progress dashed. Every bar says its year and count in a tooltip and as its name.
 */
export function CountByYear({
  points,
  partYear,
  partLabel,
  picked,
  caption,
  label,
  countOf,
}: {
  readonly points: readonly { readonly year: number; readonly count: number }[]
  readonly partYear: number | null
  /** What the year in progress is said as: „2026: an în curs". */
  readonly partLabel: string
  readonly picked: number | null
  readonly caption: ReactNode
  /** The list's name for assistive technology. */
  readonly label: string
  /** A count in words: „12 instituții". */
  readonly countOf: (count: number) => string
}) {
  const max = Math.max(1, ...points.map((point) => point.count))
  return (
    <figure>
      <figcaption className={CAPTION_CLASS}>{caption}</figcaption>
      <ol className="mt-3 flex h-40 items-end border-b" aria-label={label}>
        {points.map((point) => {
          const part = point.year === partYear
          return (
            <li key={point.year} className="h-full min-w-0 flex-1">
              <MarkTip tip={<TipLines value={countOf(point.count)} label={part ? partLabel : String(point.year)} />}>
                {/* The whole column is the target, its figure and the gap beside the bar included. */}
                <button type="button" aria-label={`${point.year}: ${countOf(point.count)}`} className="group flex h-full w-full flex-col items-center justify-end px-[3px] outline-none">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mb-1 text-[0.6875rem] leading-none tabular-nums group-hover:font-semibold group-hover:text-foreground',
                      point.year === picked ? 'font-semibold text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {countText(point.count)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'block w-full rounded-t-sm transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring motion-reduce:transition-none',
                      point.count === 0
                        ? ''
                        : part
                          ? 'border border-b-0 border-dashed border-primary bg-primary/15 group-hover:bg-primary/30 group-data-[state$=open]:bg-primary/30'
                          : point.year === picked
                            ? 'bg-primary'
                            : 'bg-primary/45 group-hover:bg-primary/70 group-data-[state$=open]:bg-primary/70',
                    )}
                    style={{ height: `${point.count > 0 ? Math.max((point.count / max) * 78, 1.5) : 0}%` }}
                  />
                </button>
              </MarkTip>
            </li>
          )
        })}
      </ol>
      <div className="mt-1.5 flex text-[0.6875rem] tabular-nums text-muted-foreground" aria-hidden="true">
        {points.map((point) => (
          <span key={point.year} className={cn('min-w-0 flex-1 text-center', point.year === picked && 'font-semibold text-foreground')}>
            ’{String(point.year).slice(2)}
            {point.year === partYear ? <span className="ml-px inline-block size-1 rounded-full bg-current align-middle opacity-70" /> : null}
          </span>
        ))}
      </div>
      {partYear !== null && points.some((point) => point.year === partYear) ? (
        <p className={cn('mt-2 inline-flex items-center gap-1.5', QUIET_NOTE_CLASS)}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-muted-foreground/70" />
          {partLabel}
        </p>
      ) : null}
    </figure>
  )
}
