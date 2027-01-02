import { ChevronDown, Download } from 'lucide-react'
import { lazy, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { ParliamentGroupVoteBreakdown } from '@/schemas/parliament'
import { LatePart } from '@/components/errors/late-part'
import { ClientOnly } from '@/components/ssr/ClientOnly'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { quietImport } from '@/lib/quiet-chunk-load'
import { cn } from '@/lib/utils'
import { getRecordName, printedCount } from '../lib/formatting'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '../lib/group-colors'
import { PARLIAMENT_ACTION_BLUE } from '../lib/hub-theme'
import {
  VOTE_DETAIL_CHART_PLOT_BG,
  voteDetailCardClassName,
  voteDetailSectionTitleClassName,
} from '../lib/vote-detail-theme'

type Props = {
  readonly groups: ReadonlyArray<ParliamentGroupVoteBreakdown>
  readonly groupColors: Readonly<Record<string, string>>
  readonly pentruTotal: number
  readonly impotrivaTotal: number
  /** The source published no totals: the bars count the names, and a dash stands for the totals. */
  readonly totalsMissing?: boolean | undefined
  readonly onDownloadResults?: () => void
  readonly embedded?: boolean
  readonly className?: string
}

export type ChartSeries = {
  readonly id: string
  readonly name: string
  readonly color: string
}

function buildChartModel(
  groups: ReadonlyArray<ParliamentGroupVoteBreakdown>,
  groupColors: Readonly<Record<string, string>>,
  pentruTotal: string,
  impotrivaTotal: string,
): {
  readonly rows: ReadonlyArray<Record<string, string | number>>
  readonly series: ReadonlyArray<ChartSeries>
} {
  const activeGroups = groups.filter(
    (group) => group.pentru > 0 || group.impotriva > 0,
  )
  const series = activeGroups.map((group) => ({
    id: group.groupId,
    name: getRecordName(group.groupName, group.groupNameMissing),
    color: groupColors[group.groupId] ?? PARLIAMENT_GROUP_FALLBACK_COLOR,
  }))

  const pentruRow: Record<string, string | number> = {
    label: t`Pentru (${pentruTotal})`,
  }
  const impotrivaRow: Record<string, string | number> = {
    label: t`Împotrivă (${impotrivaTotal})`,
  }

  for (const group of activeGroups) {
    pentruRow[group.groupId] = group.pentru
    impotrivaRow[group.groupId] = group.impotriva
  }

  return {
    rows: [pentruRow, impotrivaRow],
    series,
  }
}

function VotePartyChartShell({
  embedded,
  className,
  children,
}: {
  readonly embedded?: boolean
  readonly className?: string
  readonly children: ReactNode
}) {
  if (embedded) {
    return <div className={className}>{children}</div>
  }

  return (
    <section className={cn(voteDetailCardClassName, className)}>
      {children}
    </section>
  )
}

/**
 * The bars, loaded when the page draws them: the plotting library weighs more than the page's other scripts together.
 * The box keeps its height until they are in, and says so if they do not come (`LatePart`).
 */
const VotePartyPlot = lazy(() => quietImport(() => import('./vote-party-plot')).then((module) => ({ default: module.VotePartyPlot })))

/** UK Parliament “Votes by party” stacked bar chart */
export function VotePartyChart({
  groups,
  groupColors,
  pentruTotal,
  impotrivaTotal,
  totalsMissing,
  onDownloadResults,
  embedded = false,
  className,
}: Props) {
  const { rows, series } = buildChartModel(
    groups,
    groupColors,
    printedCount(pentruTotal, totalsMissing),
    printedCount(impotrivaTotal, totalsMissing),
  )
  const sumOf = (side: 'pentru' | 'impotriva') => groups.reduce((sum, group) => sum + group[side], 0)
  const largest = totalsMissing ? Math.max(sumOf('pentru'), sumOf('impotriva')) : Math.max(pentruTotal, impotrivaTotal)
  const conflictingTotal = groups.reduce(
    (sum, group) => sum + group.conflicting,
    0,
  )
  const unknownTotal = groups.reduce((sum, group) => sum + group.unknown, 0)

  const sectionClassName = cn('p-5 sm:p-6', className)

  if (series.length === 0) {
    return (
      <VotePartyChartShell embedded={embedded} className={sectionClassName}>
        <h2 className={voteDetailSectionTitleClassName}>
          {t`Voturi pe grupuri parlamentare`}
        </h2>
        <p className="mt-4 text-sm text-parliament-muted">
          {t`Nu există date de grup disponibile pentru această divizare.`}
        </p>
      </VotePartyChartShell>
    )
  }

  return (
    <VotePartyChartShell embedded={embedded} className={sectionClassName}>
      <h2 className={voteDetailSectionTitleClassName}>
        {t`Voturi pe grupuri parlamentare`}
      </h2>

      {conflictingTotal > 0 || unknownTotal > 0 ? (
        <p className="mt-4 border-l-4 border-parliament-error bg-parliament-surface px-4 py-3 text-sm text-parliament-fg">
          {/* Two whole sentences, so the unclear count is worded in each language. */}
          {unknownTotal > 0 ? (
            <Trans>
              Poziții fără alegere efectivă: {conflictingTotal} cu observații
              contradictorii · {unknownTotal} neclare. Sunt participări, dar nu
              intră în barele „Pentru” sau „Împotrivă”.
            </Trans>
          ) : (
            <Trans>
              Poziții fără alegere efectivă: {conflictingTotal} cu observații
              contradictorii. Sunt participări, dar nu intră în barele „Pentru”
              sau „Împotrivă”.
            </Trans>
          )}
        </p>
      ) : null}

      <div
        className="mt-5 p-4 sm:p-5"
        style={{ backgroundColor: VOTE_DETAIL_CHART_PLOT_BG }}
      >
        <div className="h-[22rem] w-full min-w-0">
          <ClientOnly>
            <LatePart>
              <VotePartyPlot rows={rows} series={series} largest={largest} />
            </LatePart>
          </ClientOnly>
        </div>
      </div>

      {onDownloadResults ? (
        <div className="mt-4 flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                className="h-10 rounded-none border-0 px-4 text-sm font-normal text-white hover:opacity-90"
                style={{ backgroundColor: PARLIAMENT_ACTION_BLUE }}
              >
                {t`Descarcă rezultatele`}
                <ChevronDown className="ml-2 h-4 w-4" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-none">
              <DropdownMenuItem onClick={onDownloadResults}>
                <Download className="mr-2 h-4 w-4" aria-hidden />
                {t`Export CSV`}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </VotePartyChartShell>
  )
}
