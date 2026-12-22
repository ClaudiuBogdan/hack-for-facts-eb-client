import { useMemo, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'

import type { AggregatedNode } from '@/components/budget-explorer/budget-transform'
import { EntityFinancialSummary } from '@/components/entities/EntityFinancialSummary'
import { EntityFinancialTrends } from '@/components/entities/EntityFinancialTrends'
import { EntityFinancialTrendsTable } from '@/components/entities/EntityFinancialTrendsTable'
import { isPartialYear } from '@/components/entities/partial-year'
import { Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME, CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { buildChallengeEntityAnalysisReportPeriod, buildChallengeEntityAnalysisTrendPeriod } from '@/features/challenges/components/analysis/challenge-entity-analysis-queries'
import type { ChallengeEntityReportControlsChange } from '@/features/challenges/components/analysis/challenge-entity-report-controls'
import { ChallengesContentFrame } from '@/features/challenges/components/layout/challenges-content-frame'
import { usePeriodLabel } from '@/hooks/use-period-label'
import { formatNormalizedValue } from '@/lib/utils'
import type { NormalizationOptions } from '@/lib/normalization'
import { GroupBreakdownCard } from './entity-group.breakdown'
import {
  transferFigures,
  trendAt,
  useGroupBreakdown,
  useGroupIdentity,
  useGroupMemberAmounts,
  useGroupPopulation,
  useGroupSeries,
  periodAnchor,
  valueAt,
  type GroupFilterBase,
  type GroupIdentity,
  type ReadState,
} from './entity-group.data'
import { GroupMapSection } from './entity-group.map'
import { GroupMembersSection } from './entity-group.members'
import {
  automaticTitle,
  formatShare,
  GroupHeader,
  GroupMessagePage,
  LeftOutNotice,
  PickerBar,
  PublicInstitutionsLink,
  SectionError,
  TransfersNoteMarker,
  TransfersStripDraft,
  type TransfersFigures,
} from './entity-group.parts'
import type { TMonth, TQuarter } from '@/schemas/reporting'
import { PROTOTYPE_MARKER, useGroupState, type GroupState } from './entity-group.state'

/** What the members' heading may carry at its end (the `group-editor` prototype's button); without it the page is as before. */
type MembersAction = (members: readonly GroupIdentity[]) => ReactNode

/**
 * The group of public institutions page (`/entities/group/<CUIs>`), composed from the entity page's parts on real
 * dev-API reads. `transfers` picks how the page speaks of transfers between institutions: a note behind a marker
 * (`note`, the approved form) or a strip with an exclude button (`strip`, for comparison only).
 */
export function EntityGroupPage({ transfers, membersAction }: { readonly transfers: 'note' | 'strip'; readonly membersAction?: MembersAction }) {
  const state = useGroupState()
  const { parsed, cap } = state
  const overCap = parsed.cuis.length > cap
  const enoughParsed = parsed.cuis.length >= 2
  const identity = useGroupIdentity(parsed.cuis, !overCap && enoughParsed)

  let body: ReactNode
  if (overCap) {
    const count = parsed.cuis.length
    body = (
      <GroupMessagePage
        title={t`Grupul are prea multe coduri`}
        body={<p>{t`Adresa are ${count} coduri CUI, iar un grup poate avea cel mult ${cap} instituții. Nu am adunat nimic: o sumă parțială ar spune altceva decât grupul cerut.`}</p>}
        action={<PublicInstitutionsLink />}
      />
    )
  } else if (!enoughParsed) {
    body = <TooFewPage leftOut={leftOutLines(state, null)} />
  } else if (identity.kind === 'loading') {
    body = <PageSkeleton />
  } else if (identity.kind === 'error') {
    body = <SectionError text={t`Nu am putut verifica ce instituții sunt în grup.`} onRetry={identity.retry} />
  } else if (identity.data.length < 2) {
    body = <TooFewPage leftOut={leftOutLines(state, identity.data)} />
  } else {
    body = <GroupBudget key={identity.data.map((entry) => entry.cui).join('-')} state={state} members={identity.data} transfers={transfers} membersAction={membersAction} />
  }

  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <PickerBar current={state.preset?.key ?? null} overridden={state.preset === null} cuis={parsed.cuis} name={state.name} onPick={(key) => state.update({ grup: key })} />
      <ChallengesContentFrame>
        <div className={CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME}>{body}</div>
      </ChallengesContentFrame>
    </div>
  )
}

export function EntityGroupNota() {
  return <EntityGroupPage transfers="note" />
}

export function EntityGroupBanda() {
  return <EntityGroupPage transfers="strip" />
}

// ───────────────────────────────────────────────── left out, too few ──

/**
 * Each thing left out of the sum, named: malformed parts, repeats, and codes that are not a public institution.
 * `members` null: the identity was not read (too few codes to ask), so no code is called unknown.
 */
function leftOutLines(state: GroupState, members: readonly GroupIdentity[] | null): readonly string[] {
  const known = new Set((members ?? []).map((member) => member.cui))
  const notInstitutions = members === null ? [] : state.parsed.cuis.filter((cui) => !known.has(cui))
  return [
    ...state.parsed.rejected.map((part) => t`„${part}" nu este un cod CUI.`),
    ...state.parsed.duplicates.map((cui) => t`${cui} apare de mai multe ori; l-am numărat o dată.`),
    ...notInstitutions.map((cui) => t`${cui} nu este o instituție publică sau nu o cunoaștem.`),
  ]
}

function TooFewPage({ leftOut }: { readonly leftOut: readonly string[] }) {
  return (
    <>
      <GroupMessagePage
        title={t`Un grup are nevoie de cel puțin două instituții`}
        body={<p>{t`Din adresă am recunoscut mai puțin de două instituții publice, așa că nu am adunat nimic. Alege instituțiile din lista instituțiilor publice și pune-le codurile CUI în adresă, despărțite de cratimă.`}</p>}
        action={<PublicInstitutionsLink />}
      />
      <LeftOutNotice lines={leftOut} />
    </>
  )
}

function PageSkeleton() {
  return (
    <>
      <div aria-busy="true" className="h-60 animate-pulse rounded-[32px] border border-border/50 bg-muted/30 sm:h-48" />
      <EntityFinancialSummary totalIncome={null} totalExpenses={null} budgetBalance={null} periodLabel="" isLoading density="compact-desktop" normalizationOptions={{ normalization: 'total', currency: 'RON' }} />
    </>
  )
}

// ──────────────────────────────────────────────────────── the budget ──

/** The transfer codes' amount and share, from the unfiltered expense rows (no extra read). */
function transfersFigures(expenseRows: ReadState<readonly AggregatedNode[]>, normalization: NormalizationOptions, count: number): ReadState<TransfersFigures> {
  if (expenseRows.kind !== 'ready') return expenseRows
  const { transfers, expenses } = transferFigures(expenseRows.data)
  return { kind: 'ready', data: { amount: formatNormalizedValue(transfers, normalization, 'compact'), share: formatShare(transfers, expenses), count } }
}

const PILL = 'h-auto rounded-full px-4 py-2 text-sm font-semibold'

type GroupBudgetProps = {
  readonly state: GroupState & { readonly update: ReturnType<typeof useGroupState>['update'] }
  readonly members: readonly GroupIdentity[]
  readonly transfers: 'note' | 'strip'
  readonly membersAction?: MembersAction
}

function GroupBudget({ state, members, transfers, membersAction }: GroupBudgetProps) {
  const { year, periodType, quarter, month, reportType, measure, update } = state
  const cuis = members.map((member) => member.cui)
  const base: GroupFilterBase = { cuis, reportType, measure }
  const [excludeTransfers, setExcludeTransfers] = useState(false)

  // One report period for every read; the evolution reads the trend period (the years, or the year's quarters or months).
  // Memoised: the map card resets its own state whenever the period it is given changes identity.
  const reportPeriod = useMemo(() => buildChallengeEntityAnalysisReportPeriod({ periodType, selectedYear: year, quarter, month }), [periodType, year, quarter, month])
  const trendPeriod = useMemo(() => buildChallengeEntityAnalysisTrendPeriod({ periodType, selectedYear: year }), [periodType, year])
  const anchor = periodAnchor(reportPeriod)

  const series = useGroupSeries(base, trendPeriod, true)
  const population = useGroupPopulation(base, reportPeriod, true)
  const expenseRows = useGroupBreakdown(base, reportPeriod, 'ch', true)
  const memberAmounts = useGroupMemberAmounts(base, reportPeriod, true)

  const automatic = automaticTitle(members.length)
  const title = state.name ?? automatic
  const periodLabel = usePeriodLabel(reportPeriod)
  const normalization: NormalizationOptions = { normalization: measure, currency: 'RON', inflation_adjusted: false, show_period_growth: false }
  const figures = transfersFigures(expenseRows, normalization, members.length)
  const trendLabel = periodType === 'QUARTER' ? 'QoQ' : periodType === 'MONTH' ? 'MoM' : undefined
  // The keys `/entities/$cui` reads for its period and report kind.
  const linkSearch = {
    year,
    ...(periodType !== 'YEAR' ? { period: periodType } : {}),
    ...(periodType === 'QUARTER' ? { quarter } : {}),
    ...(periodType === 'MONTH' ? { month } : {}),
    ...(reportType === 'DETAILED' ? { report_type: 'DETAILED' } : {}),
  }

  const onControlsChange = (patch: ChallengeEntityReportControlsChange) => {
    update({
      ...(patch.selectedYear !== undefined ? { year: patch.selectedYear } : {}),
      ...(patch.periodType !== undefined ? { periodType: patch.periodType } : {}),
      ...(patch.quarter !== undefined ? { quarter: patch.quarter } : {}),
      ...(patch.month !== undefined ? { month: patch.month } : {}),
      ...(patch.reportType === 'DETAILED' || patch.reportType === 'PRINCIPAL_AGGREGATED' ? { reportType: patch.reportType } : {}),
    })
  }
  // A bar of the evolution: a quarter or month of the selected year (the entity page's `handleSelectedPeriodChange`).
  const onSelectPeriod = (label: string) => {
    if (periodType === 'QUARTER' && /^Q[1-4]$/u.test(label)) update({ quarter: label as TQuarter })
    if (periodType === 'MONTH' && /^(0[1-9]|1[0-2])$/u.test(label)) update({ month: label as TMonth })
  }
  const toggleMeasure = () => update({ measure: measure === 'total' ? 'per_capita' : 'total' })
  const toggleReportType = () => update({ reportType: reportType === 'PRINCIPAL_AGGREGATED' ? 'DETAILED' : 'PRINCIPAL_AGGREGATED' })

  const ready = series.kind === 'ready' ? series.data : null

  return (
    <>
      <GroupHeader
        title={title}
        automaticLine={state.name ? automatic : null}
        population={population}
        periodLabel={periodLabel}
        year={year}
        periodType={periodType}
        quarter={quarter}
        month={month}
        reportType={reportType}
        measure={measure}
        onControlsChange={onControlsChange}
        onToggleMeasure={toggleMeasure}
      />

      <LeftOutNotice lines={leftOutLines(state, members)} />

      {series.kind === 'error' ? (
        <SectionError text={t`Nu am putut citi veniturile și cheltuielile grupului.`} onRetry={series.retry} />
      ) : (
        <EntityFinancialSummary
          totalIncome={ready ? valueAt(ready.incomeTrend, anchor) : null}
          totalExpenses={ready ? valueAt(ready.expenseTrend, anchor) : null}
          budgetBalance={ready ? valueAt(ready.balanceTrend, anchor) : null}
          periodLabel={periodLabel}
          isLoading={series.kind === 'loading'}
          normalizationOptions={normalization}
          trends={ready ? { income: trendAt(ready.incomeTrend, anchor), expenses: trendAt(ready.expenseTrend, anchor), balance: trendAt(ready.balanceTrend, anchor) } : undefined}
          trendLabel={trendLabel}
          partial={isPartialYear(String(year), periodType)}
          density="compact-desktop"
        />
      )}

      {transfers === 'note' ? (
        <TransfersNoteMarker figures={figures} />
      ) : (
        <TransfersStripDraft figures={figures} excluded={excludeTransfers} onToggle={() => setExcludeTransfers(!excludeTransfers)} />
      )}

      {/* Who is in the group comes first (designer, 5 Dec). */}
      <GroupMembersSection identities={members} amounts={memberAmounts} linkSearch={linkSearch} measure={measure} headerAction={membersAction?.(members)} />

      {series.kind === 'error' ? null : (
        <>
          <EntityFinancialTrends
            incomeTrend={ready?.incomeTrend ?? null}
            expenseTrend={ready?.expenseTrend ?? null}
            balanceTrend={ready?.balanceTrend ?? null}
            isLoading={series.kind === 'loading'}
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
          <EntityFinancialTrendsTable incomeTrend={ready?.incomeTrend ?? null} expenseTrend={ready?.expenseTrend ?? null} balanceTrend={ready?.balanceTrend ?? null} normalizationOptions={normalization} />
        </>
      )}

      {/* The entity page's shortcuts row under the evolution: report kind and per inhabitant, the header's state. */}
      <div className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
        <Button type="button" variant="outline" size="sm" className={PILL} onClick={toggleReportType}>
          {reportType === 'PRINCIPAL_AGGREGATED' ? t`Arată doar entitatea` : t`Arată entitatea și instituțiile`}
        </Button>
        <Button type="button" variant="outline" size="sm" className={PILL} aria-pressed={measure === 'per_capita'} onClick={toggleMeasure}>
          <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {measure === 'total' ? t`Arată per capita` : t`Arată total`}
        </Button>
      </div>

      <GroupMapSection
        members={members}
        title={title}
        reportPeriod={reportPeriod}
        year={year}
        reportType={reportType}
        measure={measure}
        periodLabel={periodLabel}
        mapKey={state.mapKey}
        onMapKeyChange={(key) => update({ mapKey: key })}
      />

      <GroupBreakdownCard base={base} reportPeriod={reportPeriod} year={year} title={title} expenseRows={expenseRows} excludeTransfers={excludeTransfers} />
    </>
  )
}
