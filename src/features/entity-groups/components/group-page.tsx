import { useMemo, useRef, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Users } from 'lucide-react'

import { EntityFinancialSummary } from '@/components/entities/EntityFinancialSummary'
import { EntityFinancialSummarySkeleton } from '@/components/entities/EntityFinancialSummarySkeleton'
import { EntityFinancialTrends } from '@/components/entities/EntityFinancialTrends'
import { isPartialYear } from '@/components/entities/partial-year'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME, CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { buildChallengeEntityAnalysisReportPeriod, buildChallengeEntityAnalysisTrendPeriod } from '@/features/challenges/components/analysis/challenge-entity-analysis-queries'
import { DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY } from '@/features/challenges/components/analysis/challenge-entity-map-preview-keys'
import type { ChallengeEntityReportControlsChange } from '@/features/challenges/components/analysis/challenge-entity-report-controls'
import { ChallengesContentFrame } from '@/features/challenges/components/layout/challenges-content-frame'
import { usePeriodLabel } from '@/hooks/use-period-label'
import type { NormalizationOptions } from '@/lib/normalization'
import { DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'
import type { AnalyticsSeries } from '@/schemas/charts'
import type { TMonth, TQuarter } from '@/schemas/reporting'
import { groupIdentityQueryOptions, groupMemberCuis, groupSeriesQueryOptions, periodAnchor, splitMembers, trendAt, valueAt, type GroupFilterBase, type GroupIdentity, type GroupKeyFigures } from '../api/group-queries'
import { useGroupTransfers } from '../hooks/use-group-transfers'
import { cleanGroupName } from '../lib/group-address'
import { memberCuis as draftCuis, type GroupDraft } from '../lib/group-draft'
import { readGroupView, type GroupSearch, type GroupView } from '../lib/group-search'
import { automaticTitle } from '../lib/group-title'
import { EditGroupButton, EditGroupSheet } from './edit-group-sheet'
import { GroupBreakdown } from './group-breakdown'
import { GroupHeader } from './group-header'
import { GroupMapSection } from './group-map'
import { GroupMembers } from './group-members'
import { GroupLeftOutNotice, GroupSectionError, GroupTooFewMessage, GroupTooManyMessage } from './group-messages'
import { GroupSumNote } from './group-sum-note'

const PILL = 'h-auto rounded-full px-4 py-2 text-sm font-semibold'

type GroupPageProps = {
  readonly cuis: readonly string[]
  readonly tooMany: boolean
}

type Locale = 'ro' | 'en'

/** What the members' heading ends with, for the members the identity read confirmed. */
type MembersAction = (members: readonly GroupIdentity[]) => ReactNode

/** One opening of the editor. */
type Editing = {
  readonly open: boolean
  /** The address's codes and the confirmed members when it was opened. */
  readonly codes: string
  readonly members: readonly GroupIdentity[]
  /** The codes „Arată grupul" is on its way to; null until it is pressed. */
  readonly nextCodes: string | null
}

type GroupViewPatch = Partial<Pick<GroupView, 'year' | 'periodType' | 'quarter' | 'month' | 'reportType' | 'measure' | 'excludeTransfers' | 'mapKey'>>

/**
 * The next search: every key the address had (children merge over the root's search, so a dropped key comes back),
 * the patch over it, and a default as no value. Of `quarter` and `month`, only the key the period reads takes the
 * patch's value (the controls send both); the other stays as the address had it.
 */
function patchGroupSearch<S extends GroupSearch>(previous: S, patch: GroupViewPatch): S {
  const period = patch.periodType === undefined ? previous.period : patch.periodType === 'YEAR' ? undefined : patch.periodType
  const changes: GroupSearch = {
    ...(patch.year === undefined ? {} : { year: patch.year === DEFAULT_SELECTED_YEAR ? undefined : patch.year }),
    period,
    ...(period === 'QUARTER' && patch.quarter !== undefined ? { quarter: patch.quarter } : {}),
    ...(period === 'MONTH' && patch.month !== undefined ? { month: patch.month } : {}),
    ...(patch.reportType === undefined ? {} : { report_type: patch.reportType === 'PRINCIPAL_AGGREGATED' ? undefined : patch.reportType }),
    ...(patch.measure === undefined ? {} : { normalization: patch.measure === 'total' ? undefined : patch.measure }),
    ...(patch.excludeTransfers === undefined ? {} : { transferFilter: patch.excludeTransfers ? 'no-transfers' : undefined }),
    ...(patch.mapKey === undefined ? {} : { map: patch.mapKey === DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY ? undefined : patch.mapKey }),
  }
  return { ...previous, ...changes }
}

/** Income − expenses per period, only where both answered (never against a missing side). */
function balanceSeries(figures: GroupKeyFigures): AnalyticsSeries {
  const expenses = new Map(figures.expense.data.map((point) => [String(point.x), point.y]))
  const data = figures.income.data.flatMap((point) => {
    const expense = expenses.get(String(point.x))
    return expense === undefined ? [] : [{ x: point.x, y: point.y - expense }]
  })
  const answered = new Set(data.map((point) => String(point.x)))
  // Both series carry the trend period's labels: those that answered, and those missing.
  const labels = [...figures.income.data.map((point) => String(point.x)), ...(figures.income.missingPeriods ?? [])]
  return { ...figures.income, seriesId: 'balance', data, missingPeriods: labels.filter((label) => !answered.has(label)) }
}

/** The group page: a message page when nothing can be summed, else the budget view of the address's institutions. */
export function GroupPage({ cuis, tooMany }: GroupPageProps) {
  const search = useSearch({ from: '/entities/group/$cuis' })
  const view = readGroupView(search)
  const locale: Locale = search.lang === 'en' ? 'en' : 'ro'
  const navigate = useNavigate({ from: '/entities/group/$cuis' })
  const codes = cuis.join('-')
  const [editing, setEditing] = useState<Editing | null>(null)
  // Back or Forward with the sheet open: its draft is another group's, so it closes, and stays closed if that group returns.
  if (editing?.open && editing.codes !== codes) setEditing({ ...editing, open: false })
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const editWantsFocus = useRef(false)

  const applyEdit = (draft: GroupDraft) => {
    const nextCodes = draftCuis(draft).join('-')
    setEditing((previous) => previous && { ...previous, open: false, nextCodes })
    // A step in the history: Back returns to the group before the change. No name is written as `undefined`, or the root's search
    // brings the old one back.
    void navigate({ to: '/entities/group/$cuis', params: { cuis: nextCodes }, search: (previous) => ({ ...previous, name: cleanGroupName(draft.name) ?? undefined }), resetScroll: false })
  }
  const focusEditButton = () => {
    editButtonRef.current?.focus()
    // Another group's button is a new one: when the group is not on the screen yet, the focus goes on to it from here.
    editWantsFocus.current = editButtonRef.current === null || (editing?.nextCodes ?? codes) !== codes
  }

  return (
    <ChallengesContentFrame>
      <div className={CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME}>
        {/* Over the cap no read is built (the options refuse the list). Keyed by the group: another group starts afresh. */}
        {tooMany ? (
          <GroupTooManyMessage title={view.name ?? automaticTitle(cuis.length)} count={cuis.length} />
        ) : (
          <GroupMembersGate
            key={codes}
            cuis={cuis}
            view={view}
            locale={locale}
            membersAction={(members) => (
              <EditGroupButton buttonRef={editButtonRef} wantsFocus={editWantsFocus} onClick={() => setEditing({ open: true, codes, members, nextCodes: null })} />
            )}
          />
        )}
      </div>
      {/* Outside the part keyed by the group, so a change of members does not take it away while it closes. */}
      <EditGroupSheet
        open={editing?.open ?? false}
        onOpenChange={(open) => setEditing((previous) => previous && { ...previous, open })}
        members={editing?.members ?? []}
        name={view.name ?? ''}
        onApply={applyEdit}
        onClosed={focusEditButton}
      />
    </ChallengesContentFrame>
  )
}

/** The identity read decides: fewer than two institutions is a message page, and no money read is mounted. */
function GroupMembersGate({ cuis, view, locale, membersAction }: { readonly cuis: readonly string[]; readonly view: GroupView; readonly locale: Locale; readonly membersAction: MembersAction }) {
  const identity = useQuery(groupIdentityQueryOptions(cuis))
  // One list per identity answer: the shared sections take it in their effects' dependencies.
  const memberCuis = useMemo(() => (identity.data === undefined ? null : groupMemberCuis(identity.data, cuis)), [identity.data, cuis])
  if (identity.isError) return <GroupSectionError text={t`Nu am putut verifica ce instituții sunt în grup.`} onRetry={() => void identity.refetch()} />
  if (identity.data === undefined || memberCuis === null) return <GroupPageSkeleton />
  const { members, unknownCuis } = splitMembers(identity.data, cuis)
  // The title counts the confirmed members, as the head does once it knows them.
  if (members.length < 2) return <GroupTooFewMessage title={view.name ?? automaticTitle(members.length)} unknownCuis={unknownCuis} />
  return <GroupBudget memberCuis={memberCuis} members={members} unknownCuis={unknownCuis} view={view} locale={locale} membersAction={membersAction} />
}

function GroupPageSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-6" role="status" aria-busy="true" aria-label={t`Se încarcă…`}>
      <div className="space-y-3 rounded-[32px] border border-border/50 px-5 py-5 sm:px-6 sm:py-7 md:px-8">
        <Skeleton className="h-11 w-2/3" />
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-9 w-40 rounded-full" />
      </div>
      <EntityFinancialSummarySkeleton density="compact-desktop" />
    </div>
  )
}

type GroupBudgetProps = {
  /** The confirmed members' CUIs (`groupMemberCuis`): every money read is built from them, as the loader's series. */
  readonly memberCuis: readonly string[]
  readonly members: readonly GroupIdentity[]
  readonly unknownCuis: readonly string[]
  readonly view: GroupView
  readonly locale: Locale
  readonly membersAction: MembersAction
}

function GroupBudget({ memberCuis, members, unknownCuis, view, locale, membersAction }: GroupBudgetProps) {
  const navigate = useNavigate({ from: '/entities/group/$cuis' })
  const { year, periodType, quarter, month, reportType, measure } = view
  const base: GroupFilterBase = { cuis: memberCuis, reportType, measure }
  // The loader's period builders: the series key is the one the server filled.
  const reportPeriod = useMemo(() => buildChallengeEntityAnalysisReportPeriod({ periodType, selectedYear: year, quarter, month }), [periodType, year, quarter, month])
  const trendPeriod = useMemo(() => buildChallengeEntityAnalysisTrendPeriod({ periodType, selectedYear: year }), [periodType, year])
  const anchor = periodAnchor(reportPeriod)
  const series = useQuery(groupSeriesQueryOptions(base, trendPeriod))
  const balance = useMemo(() => (series.data === undefined ? null : balanceSeries(series.data)), [series.data])

  const automatic = automaticTitle(members.length)
  const title = view.name ?? automatic
  const periodLabel = usePeriodLabel(reportPeriod)
  const normalization: NormalizationOptions = { normalization: measure, currency: 'RON', inflation_adjusted: false, show_period_growth: false }
  const trendLabel = periodType === 'QUARTER' ? 'QoQ' : periodType === 'MONTH' ? 'MoM' : undefined

  const update = (patch: GroupViewPatch) => void navigate({ to: '.', search: (previous) => patchGroupSearch(previous, patch), replace: true, resetScroll: false })
  const onControlsChange = (patch: ChallengeEntityReportControlsChange) =>
    update({
      year: patch.selectedYear,
      periodType: patch.periodType,
      quarter: patch.quarter,
      month: patch.month,
      reportType: patch.reportType === 'DETAILED' || patch.reportType === 'PRINCIPAL_AGGREGATED' ? patch.reportType : undefined,
    })
  // A bar of the evolution: a quarter or month of the selected year (the entity page's `handleSelectedPeriodChange`).
  const onSelectPeriod = (label: string) => {
    if (periodType === 'QUARTER' && /^Q[1-4]$/u.test(label)) update({ quarter: label as TQuarter })
    if (periodType === 'MONTH' && /^(0[1-9]|1[0-2])$/u.test(label)) update({ month: label as TMonth })
  }
  const toggleMeasure = () => update({ measure: measure === 'total' ? 'per_capita' : 'total' })
  const toggleReportType = () => update({ reportType: reportType === 'PRINCIPAL_AGGREGATED' ? 'DETAILED' : 'PRINCIPAL_AGGREGATED' })

  const income = series.data === undefined ? null : valueAt(series.data.income, anchor)
  const expenses = series.data === undefined ? null : valueAt(series.data.expense, anchor)
  // The balance is the page's: income − expenses on the full figures, shown only when both answered.
  const budgetBalance = income === null || expenses === null ? null : income - expenses
  const partial = isPartialYear(String(year), periodType)
  const trends =
    series.data === undefined || balance === null
      ? undefined
      : { income: trendAt(series.data.income, anchor), expenses: trendAt(series.data.expense, anchor), balance: trendAt(balance, anchor) }
  const transfers = useGroupTransfers({
    cuis: memberCuis,
    reportType,
    reportPeriod,
    year: periodType === 'YEAR' && !partial ? year : null,
    periodLabel,
    normalization,
    excluded: view.excludeTransfers,
    onExcludedChange: (excluded) => update({ excludeTransfers: excluded }),
    overview: { totalIncome: income, totalExpenses: expenses, budgetBalance },
    trends,
  })

  return (
    <>
      <GroupHeader
        title={title}
        automaticLine={view.name === null ? null : automatic}
        base={base}
        reportPeriod={reportPeriod}
        periodLabel={periodLabel}
        view={view}
        locale={locale}
        onControlsChange={onControlsChange}
        onToggleMeasure={toggleMeasure}
      />

      {transfers.transfersLine}

      {series.isError ? (
        <GroupSectionError text={t`Nu am putut citi veniturile și cheltuielile grupului.`} onRetry={() => void series.refetch()} />
      ) : (
        <EntityFinancialSummary
          totalIncome={income}
          // Transfers left out: the expenses without them, a note under each card, the change compared like with like.
          totalExpenses={transfers.summary ? transfers.summary.totalExpenses : expenses}
          budgetBalance={budgetBalance}
          notes={transfers.summary?.notes}
          pending={transfers.summary?.pending}
          periodLabel={periodLabel}
          isLoading={series.data === undefined}
          normalizationOptions={normalization}
          trends={transfers.summary?.trends ?? trends}
          trendLabel={trendLabel}
          partial={partial}
          density="compact-desktop"
        />
      )}

      <GroupSumNote memberCount={members.length} transfersDetail={transfers.transfersDetail} />

      <GroupLeftOutNotice unknownCuis={unknownCuis} />

      <GroupMembers members={members} base={base} reportPeriod={reportPeriod} view={view} locale={locale} headerAction={membersAction(members)} />

      {/* The card renders its own data table at its foot (dev 6ab751f2f): none is added here. */}
      {series.isError ? null : (
        <EntityFinancialTrends
          incomeTrend={series.data?.income ?? null}
          expenseTrend={series.data?.expense ?? null}
          balanceTrend={balance}
          isLoading={series.data === undefined}
          currentYear={year}
          entityName={title}
          normalizationOptions={normalization}
          onYearChange={(next) => update({ year: next })}
          onSelectPeriod={onSelectPeriod}
          periodType={periodType}
          selectedQuarter={quarter}
          selectedMonth={month}
          showControls={false}
          showChartEditorLink={false}
        />
      )}

      {/* The entity page's shortcuts row under the evolution: report kind and per inhabitant, the header's state. */}
      <div className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
        <Button type="button" variant="outline" size="sm" className={PILL} onClick={toggleReportType}>
          {/* The group's words for the two report kinds (owner, 6 Dec): what the other kind would show. */}
          {reportType === 'PRINCIPAL_AGGREGATED' ? t`Arată doar instituțiile din grup` : t`Include instituțiile finanțate`}
        </Button>
        <Button type="button" variant="outline" size="sm" className={PILL} aria-pressed={measure === 'per_capita'} onClick={toggleMeasure}>
          <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {measure === 'total' ? t`Arată per capita` : t`Arată total`}
        </Button>
      </div>

      {/* Each locality's own value with the group's outline; whole figures, as the evolution (transfers do not apply). */}
      <GroupMapSection members={members} title={title} view={view} reportPeriod={reportPeriod} periodLabel={periodLabel} locale={locale} onMapKeyChange={(mapKey) => update({ mapKey })} />

      <GroupBreakdown
        base={base}
        reportPeriod={reportPeriod}
        year={year}
        trendPeriod={trendPeriod}
        periodType={periodType}
        quarter={quarter}
        month={month}
        normalization={normalization}
        onPeriodChange={onControlsChange}
        title={title}
        locale={locale}
        // The rows leave even when they add up to zero and the cards do not change; a failed read keeps them.
        excludeTransfers={transfers.leaveOutRows}
      />
    </>
  )
}
