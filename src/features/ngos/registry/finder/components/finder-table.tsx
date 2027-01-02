import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ChevronLeft, ChevronRight, CircleCheck, CircleDashed, CircleHelp, CircleMinus, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatNgoNumber } from '@/features/ngos/hub/ngo-format'
import { ngoProfileLink } from '@/features/ngos/lib/ngo-address'
import { categoryLabel } from '@/features/ngos/organization/words'
import { isAnafWebServiceUrl } from '@/features/private-companies/lib/company-source-urls'
import { keepLanguage } from '@/lib/keep-language'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import { townLabel } from '../../counts'
import { isUnknownPlace, PAGE_SIZE, READ_CAP_PAGES, statusKeyOf, statusWord, TABLE_PAGE, TABLE_PAGE_CAP } from '../../model'
import { placeKey } from '../../place'
import { shortDate } from '../../short-date'
import type { FinderIncome, FinderRow, FinderSignal } from '../finder-api'
import type { Activity } from '../finder-contract'
import type { Relation } from '../own-list/own-list'
import { activityLabel, conflictLabel, groupText, noStatementText, reasonText, relationLabel, signalKindLabel, signalValueLabel, sourceLabel, trendLabel } from '../finder-words'

/**
 * The finder's rows: one organisation each, with its activity level, what
 * the tax office says beside it, and the income of the loaded years. The
 * level opens the facts it rests on, each with its source and date.
 */

const LEVEL_MARK: Readonly<Record<Activity, { readonly Icon: LucideIcon; readonly tone: string }>> = {
  active: { Icon: CircleCheck, tone: 'text-emerald-700 dark:text-emerald-400' },
  probably_active: { Icon: CircleDashed, tone: 'text-emerald-700 dark:text-emerald-400' },
  inactive: { Icon: CircleMinus, tone: 'text-muted-foreground' },
  // Quiet: what we do not know is no warning about the organisation.
  unclear: { Icon: CircleHelp, tone: 'text-muted-foreground' },
}

/** What the tax office says that the level does not: anything but „active". */
const TAX_WARNINGS: ReadonlySet<string> = new Set(['tax_inactive', 'tax_winding_up_or_suspended', 'tax_not_registered'])

/** A page a reader can open; nothing else is linked. */
function readerUrl(url: string | null): string | null {
  return url !== null && /^https:\/\//iu.test(url) && !isAnafWebServiceUrl(url) ? url : null
}

function amountText(income: FinderIncome): string {
  return income.amount === null ? '—' : formatNgoNumber(Number(income.amount))
}

/** A year's income: the figure, marked where it is flagged. */
function Amount({ income }: { readonly income: FinderIncome | undefined }) {
  if (!income) return <span className="text-muted-foreground">—</span>
  const flagged = t`de verificat`
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      {income.suspected === true ? (
        <span role="img" aria-label={flagged} title={flagged} className="text-amber-700 dark:text-amber-400">
          <TriangleAlert className="size-3" aria-hidden="true" />
        </span>
      ) : null}
      {amountText(income)}
    </span>
  )
}

function SignalFact({ signal, row }: { readonly signal: FinderSignal; readonly row: FinderRow }) {
  const url = readerUrl(signal.sourceUrl)
  const source = sourceLabel(signal.source)
  const income = signal.kind === 'statement' ? row.income.find((item) => item.fiscalYear === signal.fiscalYear) : undefined
  const line = income ? formatNgoNumber(income.sourceRowNumber) : null
  const date = signal.asOf ? shortDate(signal.asOf) : null
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{signalKindLabel(signal.kind, signal.fiscalYear)}</dt>
      <dd className="font-medium">{signalValueLabel(signal.value)}</dd>
      <dd className="text-xs text-muted-foreground">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-foreground">
            {signal.kind === 'statement' ? t`${source}, fișierul întregului an` : source}
          </a>
        ) : (
          source
        )}
        {line ? `, ${t`rândul ${line}`}` : ''}
        {date ? `, ${date}` : ''}
      </dd>
    </div>
  )
}

/** The level and, behind it, the facts it rests on. */
function Level({ row }: { readonly row: FinderRow }) {
  const mark = row.activity ? LEVEL_MARK[row.activity] : LEVEL_MARK.unclear
  const conflicts = row.conflicts.flatMap((conflict) => (conflict ? [conflictLabel(conflict)] : [])).join(', ')
  return (
    <Popover>
      <PopoverTrigger className="group/level inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-left text-sm sm:min-h-0">
        <mark.Icon className={cn('size-4 shrink-0', mark.tone)} aria-hidden="true" />
        <span className="underline decoration-muted-foreground/40 decoration-dotted underline-offset-4 group-hover/level:decoration-foreground">{activityLabel(row.activity)}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,22rem)] space-y-3 text-sm">
        {row.activityReason ? <p>{reasonText(row.activityReason)}</p> : null}
        <dl className="space-y-2.5">
          {row.signals.map((signal, index) => (
            <SignalFact key={index} signal={signal} row={row} />
          ))}
        </dl>
        {row.statementState === 'none_served' ? <p className="text-xs text-muted-foreground">{noStatementText()}</p> : null}
        {conflicts ? <p className="text-xs text-muted-foreground">{t`Intrările din registru ale organizației nu se potrivesc la: ${conflicts}.`}</p> : null}
      </PopoverContent>
    </Popover>
  )
}

/** The tax office's word beside the level, where it has one. */
function TaxLine({ row }: { readonly row: FinderRow }) {
  const value = row.signals.find((signal) => signal.kind === 'tax_registration')?.value ?? null
  if (value === null || value === 'no_approved_cui') return null
  const state = signalValueLabel(value)
  return <span className={cn('block whitespace-nowrap text-xs', TAX_WARNINGS.has(value) ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>{t`ANAF: ${state}`}</span>
}

/** The legal form, the place, and the status where the organisation is not simply registered. */
function rowMeta(row: FinderRow): string {
  const town = row.locality && !isUnknownPlace(row.locality) ? townLabel(row.locality, row.countyCode) : null
  const county = (row.countyCode ? countyNameRo(row.countyCode) : undefined) ?? (isUnknownPlace(row.county) ? null : row.county)
  const place = town && county && placeKey(town) === placeKey(county) ? county : [town, county].filter(Boolean).join(', ')
  const status = row.status === null ? t`stare neclară` : statusKeyOf(row.status) === 'registered' ? null : statusWord(row.status)
  return [categoryLabel(row.category), place || null, status].filter(Boolean).join(' · ')
}

/** The newest statement, where it is older than the years the table shows. */
function olderStatement(row: FinderRow, years: readonly number[]): string | null {
  const newest = row.income[0]
  if (!newest || years.includes(newest.fiscalYear)) return null
  const year = newest.fiscalYear
  const amount = amountText(newest)
  return t`ultima situație financiară: ${year}, ${amount} lei`
}

const ARROW = 'inline-flex size-11 items-center justify-center border hover:bg-muted disabled:opacity-40 sm:size-8'

export function FinderTable({
  rows: all,
  relations,
  total,
  years,
  page,
  onPage,
}: {
  readonly rows: readonly FinderRow[]
  /** The user's own labels, for the rows on their list. */
  readonly relations: readonly Relation[]
  readonly total: number
  /** The loaded years, newest first. */
  readonly years: readonly number[]
  readonly page: number
  readonly onPage: (page: number) => void
}) {
  const first = (page - 1) * TABLE_PAGE
  const rows = all.slice(first, first + TABLE_PAGE)
  const last = first + rows.length
  const more = page * TABLE_PAGE < total
  const capped = more && page >= TABLE_PAGE_CAP
  const [firstText, lastText, totalText, most] = [first + 1, last, total, Math.min(READ_CAP_PAGES * PAGE_SIZE, TABLE_PAGE_CAP * TABLE_PAGE)].map((value) => formatNgoNumber(value))
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t`Organizația`}</TableHead>
            <TableHead className="hidden sm:table-cell">{t`Activitatea`}</TableHead>
            {years.map((year) => (
              <TableHead key={year} className="hidden whitespace-nowrap text-right lg:table-cell">
                {t`Venituri ${year}`}
                <span className="block text-xs font-normal">{t`lei`}</span>
              </TableHead>
            ))}
            <TableHead className="hidden whitespace-nowrap text-right xl:table-cell">{t`Nr. registru`}</TableHead>
            <TableHead className="hidden whitespace-nowrap text-right xl:table-cell">{t`Data în registru`}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const older = olderStatement(row, years)
            const relation = relations.find(({ word }) => word !== 'none' && word === row.relation)
            const incomes = years.map((year) => ({ year, income: row.income.find((item) => item.fiscalYear === year) }))
            const trend = row.incomeTrend ? trendLabel(row.incomeTrend) : null
            return (
              <TableRow key={row.id}>
                <TableCell className="w-full max-w-0 align-top">
                  <Link
                    {...(ngoProfileLink({ cui: row.cui, registryNumber: row.registryNumber }) ?? { to: '/ngos/registry' })}
                    search={keepLanguage as never}
                    className={cn('line-clamp-2 break-words font-medium hover:underline', row.activity === 'inactive' ? 'text-muted-foreground' : 'text-foreground')}
                    title={row.nameWithheld ? undefined : (row.name ?? undefined)}
                  >
                    {row.nameWithheld ? t`Nume în curs de verificare` : (row.name ?? row.registryNumber)}
                  </Link>
                  <span className="mt-0.5 block text-xs text-muted-foreground sm:truncate">
                    {relation ? <span className="font-medium text-foreground">{relationLabel(relation)} · </span> : null}
                    {rowMeta(row)}
                    <span className="xl:hidden">{` · ${row.registryNumber}`}</span>
                  </span>
                  {row.outOfFocus ? <span className="mt-0.5 block text-xs text-muted-foreground">{groupText(row.outOfFocus)}</span> : null}
                  <span className="flex flex-wrap items-center gap-x-3 sm:hidden">
                    <Level row={row} />
                    <TaxLine row={row} />
                  </span>
                  {row.income.length > 0 && !older ? (
                    <span className="mt-1 flex flex-wrap gap-x-3 text-xs lg:hidden">
                      {incomes.map(({ year, income }) => (
                        <span key={year} className="whitespace-nowrap">
                          <span className="text-muted-foreground">{year}</span> <Amount income={income} />
                        </span>
                      ))}
                      <span className="text-muted-foreground">{trend ? t`lei, ${trend}` : t`lei`}</span>
                    </span>
                  ) : null}
                  {older ? <span className="mt-0.5 block text-xs text-muted-foreground">{older}</span> : null}
                </TableCell>
                <TableCell className="hidden align-top sm:table-cell">
                  <Level row={row} />
                  <TaxLine row={row} />
                </TableCell>
                {incomes.map(({ year, income }, index) => (
                  <TableCell key={year} className="hidden whitespace-nowrap text-right align-top lg:table-cell">
                    <Amount income={income} />
                    {index === 0 && trend ? <span className="ml-auto block max-w-24 whitespace-normal text-xs leading-tight text-muted-foreground">{trend}</span> : null}
                  </TableCell>
                ))}
                <TableCell className="hidden whitespace-nowrap text-right align-top font-mono text-xs tabular-nums text-muted-foreground xl:table-cell">{row.registryNumber}</TableCell>
                <TableCell className="hidden whitespace-nowrap text-right align-top tabular-nums text-muted-foreground xl:table-cell">{shortDate(row.registrationDate)}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {page > 1 || more ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums" aria-live="polite">{rows.length > 0 ? t`${firstText}–${lastText} din ${totalText}` : null}</span>
          <span className="flex gap-1">
            <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)} className={ARROW} aria-label={t`Pagina anterioară`}>
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button type="button" disabled={!more || capped} onClick={() => onPage(page + 1)} className={ARROW} aria-label={t`Pagina următoare`}>
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </span>
        </div>
      ) : null}
      {capped ? <p className="mt-3 text-sm text-muted-foreground">{t`Tabelul arată primele ${most} de organizații: pentru celelalte, restrânge selecția sau exportă fișierul CSV.`}</p> : null}
    </>
  )
}
