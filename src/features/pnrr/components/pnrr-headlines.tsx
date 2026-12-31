import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { cn, formatCurrency, formatNumber, getUserLocale } from '@/lib/utils'
import { cleanPnrrSearch, type PnrrAggregates, type PnrrRepeatedContract, type PnrrSearchState } from '@/schemas/pnrr'
import { convertPnrrValue, formatPnrrCurrency, type PnrrCurrencyChoice } from '../lib/formatting'
import { formatPnrrSourceDate } from '../lib/pnrr-release-context'
import type { PnrrLiveRelease } from '@/schemas/pnrr-live'
import { usePnrrCurrency } from '../lib/usePnrrCurrency'
import { isSamePublication } from '../lib/same-publication'

export type PnrrOverviewMetricStats = Pick<
  PnrrAggregates,
  | 'rawTotalValue'
  | 'projectCount'
  | 'projectRecordCount'
  | 'markedCompleteCount'
  | 'missingFinProgressCount'
  | 'noFinancialProgressCount'
  | 'loanTotal'
> &
  Partial<Pick<PnrrAggregates, 'grantTotal' | 'mixedTotal' | 'repeatedContract'>>

// Reviewed MIPE comparison (PNRR-SVVW). Only this publication has a verified
// comparison to our previous release. Never carry it forward to a new snapshot.
const decemberComparison = {
  release: 'pnrr-release-v1:pnrr-v2-20261213T140237Z-a1de37def5e9',
  previous: 21710,
  absent: 1904,
  added: 27,
}

function Figure({
  label,
  value: sourceValue,
  note,
  choice,
  sourceCurrency = 'RON',
}: {
  readonly label: string
  readonly value: number | null
  readonly note: string
  readonly choice?: PnrrCurrencyChoice
  readonly sourceCurrency?: 'EUR' | 'RON'
}) {
  const converted = sourceValue != null && choice ? convertPnrrValue(sourceValue, choice, sourceCurrency) : null
  const value = converted ? converted.amount : sourceValue
  const currency = converted?.currency
  const available = value !== null && Number.isFinite(value)
  const original =
    available && sourceValue != null && currency && currency !== sourceCurrency
      ? formatCurrency(sourceValue, 'standard', sourceCurrency)
      : undefined
  const parts =
    available && currency
      ? new Intl.NumberFormat(getUserLocale() === 'ro' ? 'ro-RO' : 'en-US', {
          notation: 'compact',
          maximumFractionDigits: 2,
        }).formatToParts(value)
      : null
  const unit = parts?.find((part) => part.type === 'compact')?.value
  const amount = parts
    ? parts
        .filter((part) => part.type !== 'compact' && part.type !== 'literal')
        .map((part) => part.value)
        .join('')
    : available
      ? formatNumber(value)
      : '—'

  return (
    <div className="flex min-w-0 flex-col gap-2 border-2 sm:gap-3 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-3 sm:p-5">
      <dt className="min-h-8 text-[11px] font-bold sm:min-h-0 uppercase tracking-wide sm:text-xs sm:tracking-wider text-[var(--pnrr-muted)]">
        {label}
      </dt>
      <dd title={original} className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 sm:gap-x-2">
        <span className="text-3xl font-black sm:text-4xl leading-none tracking-tight [overflow-wrap:anywhere] xl:text-[2.75rem]">
          {amount}
        </span>
        {parts && ' '}
        {parts && (
          <span className="text-xs font-bold sm:text-base">
            {unit ? `${unit} ${currency}` : currency}
          </span>
        )}
        {original && <span className="sr-only"> ({original})</span>}
      </dd>
      <dd className="text-xs leading-4 text-[var(--pnrr-muted)] sm:text-sm sm:leading-5 lg:min-h-10">
        {available ? note : t`Unavailable for this release`}
      </dd>
    </div>
  )
}

export function PnrrHeadlines({
  stats,
  filtered,
  allocation,
  receipts,
  payments,
}: {
  readonly stats: PnrrOverviewMetricStats
  readonly filtered: boolean
  readonly allocation: number | null
  readonly receipts: number | null
  readonly payments: number | null
}) {
  const choice = usePnrrCurrency()
  const { projectCount, markedCompleteCount } = stats
  const records = formatNumber(stats.projectRecordCount)
  const completed =
    markedCompleteCount != null && projectCount > 0
      ? t`${formatNumber(markedCompleteCount)} marked complete by MIPE (${formatNumber((100 * markedCompleteCount) / projectCount)}%)`
      : null
  return (
    <section className="space-y-3 text-[var(--pnrr-fg)] tabular-nums">
      <dl
        className={cn(
          'grid gap-3 sm:grid-cols-2 sm:gap-4',
          !filtered && 'min-[360px]:grid-cols-2 lg:grid-cols-4',
        )}
      >
        {filtered ? (
          <Figure
            label={t`Listed EU funding`}
            choice={choice}
            value={stats.rawTotalValue}
            note={t`${records} records in this selection`}
          />
        ) : (
          <>
            <Figure
              choice={choice}
              label={t`Total PNRR allocation`}
              sourceCurrency="EUR"
              value={allocation}
              note={t`Romania’s approved budget`}
            />
            <Figure
              choice={choice}
              label={t`Received from the EU`}
              sourceCurrency="EUR"
              value={receipts}
              note={t`Funds received by Romania`}
            />
            <Figure
              choice={choice}
              label={t`Project payments`}
              sourceCurrency="EUR"
              value={payments}
              note={t`Includes active and withdrawn projects`}
            />
          </>
        )}
        <Figure
          label={filtered ? t`Selected projects` : t`Listed projects`}
          value={projectCount}
          note={completed ?? t`${records} source records`}
        />
      </dl>
    </section>
  )
}

// PostgreSQL sends a space and a short UTC offset. Normalize this to a
// timezone-qualified ISO instant before formatting, including on mobile Safari.
function releaseInstant(value: string | null | undefined) {
  if (!value) return null
  const iso = value
    .replace(' ', 'T')
    .replace(/(\.\d{3})\d+/, '$1')
    .replace(/([+-]\d{2})$/, '$1:00')
  if (!/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(iso)) return null
  const instant = new Date(iso)
  return Number.isFinite(instant.getTime()) ? instant : null
}

/** In lei whatever the page's currency: it explains the ministry's list. */
function RepeatedContractNote({ contract }: { readonly contract: PnrrRepeatedContract }) {
  const total = formatNumber((contract.totalValueRon ?? 0) / 1e9)
  const vat = formatNumber(contract.vatValueRon)
  const counted = formatNumber(contract.countedRon / 1e9)
  const leftOut = formatNumber(contract.leftOutRon / 1e9)
  const projectNumber = contract.engagementId

  return (
    <div className="space-y-1 sm:col-span-2">
      <h3 className="font-bold">{t`One contract counted once`}</h3>
      <p>
        <Trans>
          The A7 motorway, Bacău–Pașcani section, is on the MIPE list in two rows, each with the value of the whole
          contract: RON {total} billion, with the same VAT, RON {vat}. We count it once, with the row updated more
          recently: RON {counted} billion in EU funding. The other row, with RON {leftOut} billion, is left out of the
          totals. Check it in project{' '}
          <Link
            to="/pnrr"
            search={(previous) =>
              cleanPnrrSearch({
                ...(previous as Partial<PnrrSearchState>),
                view: 'overview',
                panel: 'project',
                panelProjectId: contract.projectId,
              })
            }
            resetScroll={false}
            className="font-bold underline underline-offset-4"
          >
            {projectNumber}
          </Link>
          .
        </Trans>
      </p>
    </div>
  )
}

export function PnrrOverviewDetails({
  stats,
  filtered,
  release,
}: {
  readonly stats: PnrrOverviewMetricStats
  readonly filtered: boolean
  readonly release?: PnrrLiveRelease | null
}) {
  const currency = usePnrrCurrency()
  const { projectCount, noFinancialProgressCount, missingFinProgressCount } =
    stats
  const comparison =
    !filtered &&
    isSamePublication(release?.releaseId, decemberComparison.release) &&
    projectCount ===
      decemberComparison.previous -
        decemberComparison.absent +
        decemberComparison.added
  const listed = formatPnrrCurrency(stats.rawTotalValue, currency)
  const records = formatNumber(stats.projectRecordCount)
  const source = release?.lanes.find(
    (lane) => lane.lane === 'mipe_projects',
  )?.asOf
  const instant = releaseInstant(release?.completedAt)
  const localTime =
    instant &&
    new Intl.DateTimeFormat(getUserLocale() === 'ro' ? 'ro-RO' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Europe/Bucharest',
    }).format(instant)

  return (
    <section className="text-[var(--pnrr-fg)] tabular-nums">
      <Collapsible className="border-y border-[var(--pnrr-border)]">
        <CollapsibleTrigger className="group flex w-full items-center gap-3 py-4 text-left text-sm focus-visible:outline-2">
          <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="font-bold group-hover:underline">
              {comparison ? t`What changed` : t`Project data details`}
            </span>
            {instant && localTime && (
              <time
                className="text-[var(--pnrr-muted)]"
                dateTime={instant.toISOString()}
              >
                {t`Updated on ${localTime} (Bucharest time)`}
              </time>
            )}
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 group-data-[state=open]:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="grid gap-5 pb-5 pt-2 text-sm sm:grid-cols-2">
          {source && (
            <p className="sm:col-span-2">{t`MIPE project list dated ${formatPnrrSourceDate(source)}`}</p>
          )}
          {comparison && (
            <div className="space-y-1 sm:col-span-2">
              <h3 className="font-bold">{t`15 October 2026: ${formatNumber(decemberComparison.previous)} projects · Current list: ${formatNumber(projectCount)}`}</h3>
              <p>{t`${formatNumber(decemberComparison.absent)} no longer appear and ${formatNumber(decemberComparison.added)} were added. Absence from the list does not confirm cancellation.`}</p>
            </div>
          )}
          {stats.repeatedContract && <RepeatedContractNote contract={stats.repeatedContract} />}
          {stats.grantTotal != null && stats.mixedTotal != null && (
            <div className="space-y-1">
              <h3 className="font-bold">{t`${listed} in listed EU funding · ${records} records`}</h3>
              <p>{t`Grants ${formatPnrrCurrency(stats.grantTotal, currency)} · Loans ${formatPnrrCurrency(stats.loanTotal, currency)} · Mixed ${formatPnrrCurrency(stats.mixedTotal, currency)}`}</p>
            </div>
          )}
          <div className="space-y-1">
            <h3 className="font-bold">{t`Financial reporting`}</h3>
            <p>
              {noFinancialProgressCount == null
                ? t`${formatNumber(missingFinProgressCount)} projects with at least one missing financial progress value`
                : t`${formatNumber(noFinancialProgressCount)} projects without reported financial progress and ${formatNumber(missingFinProgressCount - noFinancialProgressCount)} with partial data.`}
            </p>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}
