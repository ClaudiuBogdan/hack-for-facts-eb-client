import { memo, type ReactNode, useCallback, useId } from 'react'
import { Trans } from '@lingui/react/macro'
import { t } from '@lingui/core/macro'
import { usePnrrCurrency } from '../../lib/usePnrrCurrency'
import { formatPnrrCurrency, formatPnrrPercentage, type PnrrCurrencyChoice } from '../../lib/formatting'
import type {
  PnrrProject,
  PnrrReportedProgress,
  PnrrSearchState,
} from '@/schemas/pnrr'
import { PNRR_COMPONENTS } from '../../data/component-definitions'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  MoreHorizontal,
} from 'lucide-react'
import { pnrrProjectName } from '../../lib/project-title'
import { PnrrProjectTitle, PnrrWithheldLegend } from '../PnrrProjectTitle'
import { PaidDate } from '../paid-date'
import { PossibleDuplicateSign } from '../possible-duplicate'
import { PnrrNoProjects, PnrrProjectPager, PnrrSelectedProject, type PnrrProjectPagerProps } from './pnrr-project-list-parts'
import type {
  PnrrWorkerProjectPage,
  PnrrWorkerProjectRow,
} from '../../workers/pnrr-worker-types'

function SortIcon({
  active,
  order,
}: {
  readonly active: boolean
  readonly order: 'asc' | 'desc'
}) {
  if (!active)
    return (
      <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 text-[var(--pnrr-muted)]" />
    )
  return order === 'asc' ? (
    <ArrowUp className="ml-1.5 h-3.5 w-3.5 text-[var(--pnrr-fg)]" />
  ) : (
    <ArrowDown className="ml-1.5 h-3.5 w-3.5 text-[var(--pnrr-fg)]" />
  )
}

function SortableTableHead({
  column,
  label,
  note,
  currentSortBy,
  currentSortOrder,
  onSort,
  align = 'left',
  className = '',
}: {
  readonly column: PnrrSearchState['sortBy']
  readonly label: ReactNode
  readonly note?: ReactNode
  readonly currentSortBy: PnrrSearchState['sortBy']
  readonly currentSortOrder: 'asc' | 'desc'
  readonly onSort: (column: PnrrSearchState['sortBy']) => void
  readonly align?: 'left' | 'right'
  readonly className?: string
}) {
  const isActive = currentSortBy === column
  return (
    <TableHead
      className={`text-sm font-black uppercase text-[var(--pnrr-fg)] ${className}`}
      aria-sort={
        isActive
          ? currentSortOrder === 'asc'
            ? 'ascending'
            : 'descending'
          : 'none'
      }
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`flex w-full items-center py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)] ${
          align === 'right' ? 'justify-end text-right' : 'justify-start text-left'
        }`}
      >
        {label}
        <SortIcon active={isActive} order={currentSortOrder} />
      </button>
      {note}
    </TableHead>
  )
}

function getProgressValue(
  progress: PnrrProject['techProgress'] | PnrrProject['finProgress'],
): number | null {
  return typeof progress === 'number' ? progress : null
}

function getProgressLabel(progress: PnrrReportedProgress): string {
  if (progress === null) return t`N/A`
  if (progress === 'under-30-reported') return t`Under 30% (reported category)`
  if (progress === 'in-implementation') {
    return t`In implementation (percentage not published)`
  }
  return formatPnrrPercentage(progress)
}

function CompactProgress({
  progress,
  color,
  variantCount = 0,
}: {
  readonly progress: PnrrReportedProgress
  readonly color: string
  readonly variantCount?: number
}) {
  const numericValue = getProgressValue(progress)
  const label = getProgressLabel(progress)

  if (numericValue === null) {
    return (
      <span
        className="inline-flex min-h-7 max-w-36 items-center border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] px-2 text-[10px] font-bold leading-tight text-[var(--pnrr-muted)]"
        title={label}
      >
        {progress === null ? t`N/A` : label}
        {variantCount > 0 && ` +${variantCount}`}
      </span>
    )
  }

  return (
    <div className="flex w-32 items-center gap-2">
      <div
        className="h-2 flex-1 rounded-full"
        style={{ backgroundColor: `${color}26` }}
      >
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.min(numericValue, 100)}%`,
            backgroundColor: color,
          }}
        />
      </div>
      <span className="w-14 shrink-0 text-right text-xs tabular-nums text-[var(--pnrr-fg)]">
        {label}
        {variantCount > 0 && ` +${variantCount}`}
      </span>
    </div>
  )
}

function getProjectValue(project: Pick<PnrrProject, 'listedFundingTotalRon' | 'listedFundingRon'>): number {
  return project.listedFundingTotalRon ?? project.listedFundingRon
}

function getVariantCount(
  project: PnrrProject,
  key: keyof NonNullable<PnrrProject['variantCounts']>,
): number {
  return project.variantCounts?.[key] ?? 0
}

function ValueWithVariants({
  value,
  variantCount,
}: {
  readonly value: string
  readonly variantCount: number
}) {
  return (
    <span className="inline-flex items-center gap-1">
      <span>{value}</span>
      {variantCount > 0 && (
        <span className="text-xs font-black text-[var(--pnrr-muted)]">
          +{variantCount}
        </span>
      )}
    </span>
  )
}

type ProjectRowProps = {
  readonly project: PnrrWorkerProjectRow
  readonly currency: PnrrCurrencyChoice
  readonly onSelect: (project: PnrrWorkerProjectRow) => void
}

const ProjectRow = memo(function ProjectRow({
  project,
  currency,
  onSelect,
}: ProjectRowProps) {
  const comp = PNRR_COMPONENTS[project.componentCode]
  const projectValue = getProjectValue(project)
  const progressColor = comp?.color ?? 'var(--pnrr-blue)'

  return (
    <TableRow
      className="cursor-pointer border-b border-[var(--pnrr-border)] transition-colors hover:bg-[var(--pnrr-bg)]"
      onClick={() => onSelect(project)}
      tabIndex={0}
      aria-label={t`Open project details: ${pnrrProjectName(project)}`}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(project)
        }
      }}
    >
      <TableCell className="max-w-[360px] py-3">
        <div className="flex items-center gap-2">
          <PossibleDuplicateSign measure={project.possibleDuplicateMeasure} />
          <span
            className="truncate text-sm text-[var(--pnrr-fg)]"
            title={project.title || undefined}
          >
            <PnrrProjectTitle project={project} />
          </span>
        </div>
      </TableCell>
      <TableCell className="max-w-[280px] py-3">
        <div className="flex flex-col">
          <span
            className="truncate text-sm font-medium uppercase leading-tight text-[var(--pnrr-fg)]"
            title={project.beneficiary}
          >
            {project.beneficiary}
          </span>
          {project.cui && (
            <span className="text-xs text-[var(--pnrr-muted)]">
              {project.cui}
            </span>
          )}
        </div>
      </TableCell>
      <TableCell className="py-3">
        {comp && (
          <span
            className="inline-flex h-7 min-w-[2.5rem] items-center justify-center rounded border px-1.5 text-xs font-bold"
            style={{
              borderColor: comp.color,
              color: comp.color,
              backgroundColor: `${comp.color}14`,
            }}
          >
            {project.componentCode}
            {getVariantCount(project, 'components') > 0 && (
              <span className="ml-1 text-[10px] opacity-80">
                +{getVariantCount(project, 'components')}
              </span>
            )}
          </span>
        )}
      </TableCell>
      <TableCell className="py-3 text-sm text-[var(--pnrr-fg)]">
        <ValueWithVariants
          value={project.county}
          variantCount={getVariantCount(project, 'counties')}
        />
      </TableCell>
      <TableCell className="py-3 text-right text-sm tabular-nums text-[var(--pnrr-fg)]">
        {formatPnrrCurrency(projectValue, currency)}
      </TableCell>
      <TableCell className="py-3">
        <CompactProgress
          progress={project.techProgress}
          color={progressColor}
          variantCount={getVariantCount(project, 'techProgress')}
        />
      </TableCell>
      <TableCell className="py-3">
        <CompactProgress
          progress={project.finProgress}
          color={progressColor}
          variantCount={getVariantCount(project, 'finProgress')}
        />
      </TableCell>
      <TableCell className="w-12 py-3 text-right">
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-sm border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] text-[var(--pnrr-fg)] hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)]"
          aria-label={t`Open project details: ${pnrrProjectName(project)}`}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(project)
          }}
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </TableCell>
    </TableRow>
  )
})

export function PnrrProjectTable({ page, filterState, ...pager }: PnrrProjectPagerProps & { readonly page: PnrrWorkerProjectPage }) {
  const currency = usePnrrCurrency()
  const { setSorting } = filterState
  const currentSortBy = page.sortBy
  const currentSortOrder = page.sortOrder

  const toggleSort = useCallback(
    (column: PnrrSearchState['sortBy']) => {
      if (currentSortBy === column) {
        setSorting(column, currentSortOrder === 'asc' ? 'desc' : 'asc')
      } else {
        setSorting(column, 'desc')
      }
    },
    [currentSortBy, currentSortOrder, setSorting],
  )

  if (page.totalCount === 0) return <PnrrNoProjects filterState={filterState} />

  return (
    <div className="space-y-4">
      <PnrrSelectedProject filterState={filterState} />

      {/* Desktop table */}
      <div className="hidden overflow-hidden border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] md:block">
        <Table>
          <TableHeader>
            <TableRow className="border-b-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] hover:bg-[var(--pnrr-card)]">
              <SortableTableHead
                column="title"
                label={<Trans>Project Title</Trans>}
                currentSortBy={currentSortBy}
                currentSortOrder={currentSortOrder}
                onSort={toggleSort}
                className="w-[360px]"
              />
              <SortableTableHead
                column="beneficiary"
                label={<Trans>Beneficiary</Trans>}
                currentSortBy={currentSortBy}
                currentSortOrder={currentSortOrder}
                onSort={toggleSort}
              />
              <SortableTableHead
                column="component"
                label={<Trans>Comp.</Trans>}
                currentSortBy={currentSortBy}
                currentSortOrder={currentSortOrder}
                onSort={toggleSort}
              />
              <SortableTableHead
                column="county"
                label={<Trans>County</Trans>}
                currentSortBy={currentSortBy}
                currentSortOrder={currentSortOrder}
                onSort={toggleSort}
              />
              <SortableTableHead
                column="value"
                label={<Trans>EU funding</Trans>}
                currentSortBy={currentSortBy}
                currentSortOrder={currentSortOrder}
                onSort={toggleSort}
                align="right"
              />
              <SortableTableHead
                column="techProgress"
                label={<Trans>Technical reported</Trans>}
                currentSortBy={currentSortBy}
                currentSortOrder={currentSortOrder}
                onSort={toggleSort}
              />
              <SortableTableHead
                column="finProgress"
                label={<Trans>Financial reported</Trans>}
                note={<PaidDate className="pb-2" />}
                currentSortBy={currentSortBy}
                currentSortOrder={currentSortOrder}
                onSort={toggleSort}
              />
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.rows.map((project) => (
              <ProjectRow
                key={project.id}
                project={project}
                currency={currency}
                onSelect={(selected) => filterState.openProjectPanel(selected.id)}
              />
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <PaidDate withTechnical className="md:hidden" />
      <div className="space-y-3 md:hidden">
        {page.rows.map((project) => (
          <PnrrProjectCard
              key={project.id}
            project={project}
            onClick={() => filterState.openProjectPanel(project.id)}
            currency={currency}
          />
        ))}
      </div>

      <PnrrWithheldLegend projects={page.rows} className="text-sm text-[var(--pnrr-muted)]" />

      <PnrrProjectPager page={page} filterState={filterState} {...pager} />
    </div>
  )
}

function PnrrProjectCard({
  project,
  onClick,
  currency,
}: {
  readonly project: PnrrWorkerProjectRow
  readonly onClick: () => void
  readonly currency: PnrrCurrencyChoice
}) {
  const comp = PNRR_COMPONENTS[project.componentCode]
  const projectValue = getProjectValue(project)
  const progressColor = comp?.color ?? 'var(--pnrr-fg)'
  const duplicateSignId = useId()

  return (
    <div
      className="cursor-pointer border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-4 transition-colors hover:bg-[var(--pnrr-bg)]"
      style={{ borderRadius: '6px' }}
      onClick={onClick}
      role="button"
      tabIndex={0}
      aria-label={t`Open project details: ${pnrrProjectName(project)}`}
      aria-describedby={project.possibleDuplicateMeasure ? duplicateSignId : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
    >
      <div className="flex items-start gap-2">
        <PossibleDuplicateSign id={duplicateSignId} measure={project.possibleDuplicateMeasure} />
        <p className="text-sm font-bold leading-snug line-clamp-2 text-[var(--pnrr-fg)]">
          <PnrrProjectTitle project={project} />
        </p>
      </div>

      {/* Meta row: component, county, value */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {comp && (
          <span
            className="inline-flex h-7 min-w-[2.5rem] items-center justify-center border-2 px-1.5 text-[10px] font-black"
            style={{ borderColor: comp.color, color: comp.color }}
          >
            {project.componentCode}
            {getVariantCount(project, 'components') > 0 && (
              <span className="ml-1 opacity-80">
                +{getVariantCount(project, 'components')}
              </span>
            )}
          </span>
        )}
        <span className="text-xs text-[var(--pnrr-muted)]">
          <ValueWithVariants
            value={project.county}
            variantCount={getVariantCount(project, 'counties')}
          />
        </span>
        <span className="ml-auto text-sm font-black tabular-nums text-[var(--pnrr-fg)]">
          {formatPnrrCurrency(projectValue, currency)}
        </span>
      </div>

      {/* Beneficiary */}
      <p className="mt-2 text-xs text-[var(--pnrr-muted)] line-clamp-1">
        {project.beneficiary}
      </p>

      {/* Progress */}
      <div className="mt-3 space-y-2">
        <div className="flex items-center gap-3">
          <span className="w-20 shrink-0 text-xs font-bold text-[var(--pnrr-fg)]">
            <Trans>Technical reported</Trans>
          </span>
          <CompactProgress
            progress={project.techProgress}
            color={progressColor}
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="w-20 shrink-0 text-xs font-bold text-[var(--pnrr-fg)]">
            <Trans>Financial reported</Trans>
          </span>
          <CompactProgress
            progress={project.finProgress}
            color={progressColor}
          />
        </div>
      </div>
    </div>
  )
}

