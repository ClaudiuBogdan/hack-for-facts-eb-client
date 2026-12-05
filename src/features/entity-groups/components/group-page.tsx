import { plural, t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import { useSearch } from '@tanstack/react-router'
import { buildChallengeEntityAnalysisReportPeriod, buildChallengeEntityAnalysisTrendPeriod } from '@/features/challenges/components/analysis/challenge-entity-analysis-queries'
import { ChallengesContentFrame } from '@/features/challenges/components/layout/challenges-content-frame'
import { groupIdentityQueryOptions, groupSeriesQueryOptions, periodAnchor, splitMembers, valueAt } from '../api/group-queries'
import { readGroupView, type GroupView } from '../lib/group-search'

type GroupPageProps = {
  readonly cuis: readonly string[]
  readonly tooMany: boolean
}

/** The group page. A placeholder until the page's body lands (plan, Task 5): the title, the count, the read figures. */
export function GroupPage({ cuis, tooMany }: GroupPageProps) {
  const view = readGroupView(useSearch({ from: '/entities/group/$cuis' }))
  const count = cuis.length
  const automatic = plural(count, { one: 'Grup de # instituție publică', few: 'Grup de # instituții publice', other: 'Grup de # de instituții publice' })
  return (
    <ChallengesContentFrame>
      <h1 className="text-3xl font-bold">{view.name ?? automatic}</h1>
      {view.name === null ? null : <p className="text-muted-foreground">{automatic}</p>}
      {tooMany ? null : <GroupFiguresDraft cuis={cuis} view={view} />}
    </ChallengesContentFrame>
  )
}

/** The two prefetched reads as plain values, so the server's HTML shows whether they arrived. */
function GroupFiguresDraft({ cuis, view }: { readonly cuis: readonly string[]; readonly view: GroupView }) {
  const identity = useQuery(groupIdentityQueryOptions(cuis))
  const series = useQuery(
    groupSeriesQueryOptions(
      { cuis, reportType: view.reportType, measure: view.measure },
      buildChallengeEntityAnalysisTrendPeriod({ periodType: view.periodType, selectedYear: view.year }),
    ),
  )
  const anchor = periodAnchor(buildChallengeEntityAnalysisReportPeriod({ periodType: view.periodType, selectedYear: view.year, quarter: view.quarter, month: view.month }))
  const split = identity.data === undefined ? null : splitMembers(identity.data, cuis)
  const income = series.data === undefined ? null : valueAt(series.data.income, anchor)
  const expense = series.data === undefined ? null : valueAt(series.data.expense, anchor)
  return (
    <dl className="mt-4 grid grid-cols-2 gap-1 text-sm" data-testid="group-page-draft">
      <dt>{t`Membri`}</dt>
      <dd data-testid="group-members">{split === null ? '…' : `${String(split.members.length)} / ${String(split.unknownCuis.length)}`}</dd>
      <dt>{t`Perioada`}</dt>
      <dd>{anchor}</dd>
      <dt>{t`Venituri`}</dt>
      <dd data-testid="group-income">{income === null ? '…' : String(income)}</dd>
      <dt>{t`Cheltuieli`}</dt>
      <dd data-testid="group-expense">{expense === null ? '…' : String(expense)}</dd>
    </dl>
  )
}
