import { useId } from 'react'
import { t } from '@lingui/core/macro'
import { Plural, Trans } from '@lingui/react/macro'
import { ChevronRight } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { formatNumber } from '@/lib/utils'
import { PNRR_COMPARISON_VALUES, type PnrrComparison } from '@/schemas/pnrr'
import { getComparisonName, getComparisonText } from '../../lib/comparison-texts'
import { groupByRecord } from '../../lib/comparisons'
import { formatPnrrCurrency } from '../../lib/formatting'
import { formatPnrrSourceDate, usePnrrListDate } from '../../lib/pnrr-release-context'
import { usePnrrCurrency } from '../../lib/usePnrrCurrency'
import type { PnrrWorkerComparisonModel, PnrrWorkerProjectRow } from '../../workers/pnrr-worker-types'
import { ComparedRecordNote } from '../compared-record-note'
import { DoneAndPaidBars, DoneAndPaidKey, DoneAndPaidText } from '../done-and-paid'
import { PnrrProjectSearchInput } from '../filters/PnrrProjectSearchInput'
import { PnrrProjectTitle, PnrrWithheldLegend } from '../PnrrProjectTitle'
import { PnrrNoProjects, PnrrProjectPager, PnrrSelectedProject, type PnrrProjectPagerProps } from '../table/pnrr-project-list-parts'

/** How each comparison looks, drawn like a project's own bars: an example, not an average. */
const EXAMPLES: Readonly<Record<PnrrComparison, { readonly done: number; readonly paid: number }>> = {
  'low-after-end': { done: 22, paid: 12 },
  'paid-at-zero': { done: 0, paid: 30 },
  'over-100-paid': { done: 100, paid: 128 },
  'paid-far-ahead': { done: 25, paid: 90 },
}

/**
 * What is worth checking: the ministry's own figures held against each other.
 * It never says that something is wrong, and it adds up no money, because one
 * project can match several comparisons.
 */
export function PnrrComparisonsView({
  model,
  filterState,
  ...pager
}: { readonly model: PnrrWorkerComparisonModel } & Omit<PnrrProjectPagerProps, 'page'>) {
  const chosen = filterState.search.comparisons ?? []

  return (
    <div className="space-y-8 tabular-nums text-[var(--pnrr-fg)]">
      <header className="max-w-3xl">
        <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl">
          <Trans>What is worth checking</Trans>
        </h1>
        <p className="mt-2 text-base leading-6 text-[var(--pnrr-muted)]">
          <Trans>
            We automatically compare the figures published by the Ministry of Investments and European Projects. A project that appears here does not necessarily
            have irregularities.
          </Trans>
        </p>
      </header>

      <Comparisons model={model} chosen={chosen} onChange={filterState.setComparisons} />

      <section aria-label={t`Projects`} className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="text-xl font-black">
            <Plural value={model.page.totalCount} one="# project" other="# projects" />
            <span className="ml-2 text-sm font-medium text-[var(--pnrr-muted)]">
              <Trans>largest first</Trans>
            </span>
          </h2>
          <PnrrProjectSearchInput filterState={filterState} inputId="pnrr-compared-project-search" className="sm:w-96" />
        </div>
        <PnrrSelectedProject filterState={filterState} />
        {model.page.totalCount === 0 ? (
          <PnrrNoProjects filterState={filterState} />
        ) : (
          <>
            <ul className="divide-y divide-[var(--pnrr-subtle)] border-y-2 border-[var(--pnrr-border)]">
              {model.page.rows.map((project) => (
                <ComparedProject
                  key={project.id}
                  project={project}
                  chosen={chosen}
                  onOpen={() => filterState.openProjectPanel(project.id)}
                />
              ))}
            </ul>
            <PnrrWithheldLegend projects={model.page.rows} className="text-sm text-[var(--pnrr-muted)]" />
            <PnrrProjectPager page={model.page} filterState={filterState} {...pager} />
          </>
        )}
      </section>
    </div>
  )
}

function Comparisons({
  model,
  chosen,
  onChange,
}: {
  readonly model: PnrrWorkerComparisonModel
  readonly chosen: readonly PnrrComparison[]
  readonly onChange: (chosen: readonly PnrrComparison[]) => void
}) {
  const listDate = usePnrrListDate()
  const zeroCount = formatNumber(model.lowAfterEndAtZeroCount)
  const partCount = formatNumber(model.withPartialPaidPercentageCount)

  return (
    <section aria-label={t`Comparisons`}>
      <p className="text-base">
        <Trans>
          <strong className="text-2xl font-black">{formatNumber(model.comparedProjectCount)}</strong> of{' '}
          <Plural value={model.projectCount} one="# project" other="# projects" />{' '}
          <Plural value={model.comparedProjectCount} one="appears" other="appear" /> in at least one comparison
        </Trans>
      </p>
      <p className="mt-1 text-sm leading-5 text-[var(--pnrr-muted)]">
        <Trans>Tick one or more comparisons to see only their projects. The bars here are examples.</Trans>
      </p>
      <DoneAndPaidKey listDate={formatPnrrSourceDate(listDate, 'long')} className="py-3" />
      <ul className="divide-y-2 divide-[var(--pnrr-border)] border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)]">
        {PNRR_COMPARISON_VALUES.map((comparison) => (
          <ComparisonOption
            key={comparison}
            comparison={comparison}
            count={model.comparisonCounts[comparison]}
            note={comparison === 'low-after-end' && model.lowAfterEndAtZeroCount > 0 ? t`For ${zeroCount} of them it is 0%: only the report may be missing.` : undefined}
            checked={chosen.includes(comparison)}
            onCheckedChange={(checked) =>
              onChange(PNRR_COMPARISON_VALUES.filter((value) => (value === comparison ? checked : chosen.includes(value))))
            }
          />
        ))}
      </ul>
      <p className="mt-3 max-w-4xl text-sm leading-5">
        <Trans>A project can appear in several comparisons.</Trans>{' '}
        <Trans>
          For <Plural value={model.withoutPaidPercentageCount} one="# project" other="# projects" /> the ministry has published no financial percentage, and for{' '}
          {partCount} only for some records. That does not mean zero payments: there we make only the first comparison.
        </Trans>
      </p>
    </section>
  )
}

function ComparisonOption({
  comparison,
  count,
  note,
  checked,
  onCheckedChange,
}: {
  readonly comparison: PnrrComparison
  readonly count: number
  readonly note?: string
  readonly checked: boolean
  readonly onCheckedChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <li>
      <label
        htmlFor={id}
        className="grid cursor-pointer grid-cols-[1.25rem_1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-4 hover:bg-[var(--pnrr-hover)] has-[[data-state=checked]]:bg-[var(--pnrr-hover)] sm:grid-cols-[1.25rem_9rem_1fr_auto] sm:gap-x-6 sm:px-5"
      >
        <Checkbox
          id={id}
          aria-labelledby={`${id}-name`}
          aria-describedby={`${id}-count ${id}-text`}
          checked={checked}
          onCheckedChange={(value) => onCheckedChange(value === true)}
          className="size-5 rounded-none border-2 border-[var(--pnrr-border)] data-[state=checked]:bg-[var(--pnrr-fg)] data-[state=checked]:text-[var(--pnrr-bg)]"
        />
        <DoneAndPaidBars {...EXAMPLES[comparison]} className="order-4 col-span-2 col-start-2 max-w-36 sm:order-none sm:col-span-1 sm:col-start-auto" />
        <span>
          <span id={`${id}-name`} className="block text-base font-black leading-6">
            {getComparisonName(comparison)}
          </span>
          <span id={`${id}-text`} className="block text-sm leading-5">
            {getComparisonText(comparison)} {note}
          </span>
        </span>
        <span id={`${id}-count`} className="text-right">
          <span className="block text-2xl font-black leading-7">{formatNumber(count)}</span>{' '}
          <span className="block text-xs text-[var(--pnrr-muted)]">
            <Plural value={count} one="project" other="projects" />
          </span>
        </span>
      </label>
    </li>
  )
}

function ComparedProject({
  project,
  chosen,
  onOpen,
}: {
  readonly project: PnrrWorkerProjectRow
  readonly chosen: readonly PnrrComparison[]
  readonly onOpen: () => void
}) {
  const currency = usePnrrCurrency()

  return (
    <li className="relative grid gap-x-6 gap-y-3 py-4 hover:bg-[var(--pnrr-hover)] sm:px-3 lg:grid-cols-[minmax(0,1fr)_32.5rem_8rem_1.25rem] lg:items-center">
      <div className="min-w-0 max-lg:pr-8">
        <button
          type="button"
          onClick={onOpen}
          className="line-clamp-2 text-left text-base font-bold leading-6 outline-none after:absolute after:inset-0 after:z-10 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[var(--pnrr-blue)]"
        >
          <PnrrProjectTitle project={project} />
        </button>
        <p className="truncate text-sm text-[var(--pnrr-muted)]">{project.beneficiary}</p>
      </div>
      <div className="space-y-4">
        {groupByRecord(project.comparisonMatches, chosen).map(({ record, comparisons }) => (
          <div key={record.recordId} className="grid gap-x-6 gap-y-3 lg:grid-cols-[13rem_18rem] lg:items-center">
            <div>
              <DoneAndPaidBars done={record.techProgress} paid={record.finProgress} />
              <DoneAndPaidText done={record.techProgress} paid={record.finProgress} className="mt-2" />
            </div>
            <div className="text-sm leading-5">
              {comparisons.map((comparison) => (
                <p key={comparison} className="font-bold">
                  {getComparisonName(comparison)}
                </p>
              ))}
              <p className="text-[var(--pnrr-muted)]">{t`End date: ${formatPnrrSourceDate(record.endDate)}`}</p>
              <ComparedRecordNote record={record} recordCount={project.recordCount} />
            </div>
          </div>
        ))}
      </div>
      <p className="flex items-baseline gap-2 lg:block lg:text-right">
        <span className="text-base font-black">
          {formatPnrrCurrency(project.listedFundingTotalRon ?? project.listedFundingRon, currency, 'compact')}
        </span>{' '}
        <span className="text-xs text-[var(--pnrr-muted)] lg:block">
          <Trans>EU funding</Trans>
        </span>
      </p>
      <ChevronRight aria-hidden className="size-5 text-[var(--pnrr-muted)] max-lg:absolute max-lg:right-0 max-lg:top-4.5 sm:max-lg:right-3" />
    </li>
  )
}
