/**
 * DetailTable Component for Commitments Bugetare
 *
 * Color-coded table showing budget chapters with commitments,
 * payments, and unpaid amounts. Rows are expandable to show
 * hierarchical drill-down: Chapter -> Subchapter -> Paragraph -> Economic.
 * Column headers are clickable for sorting.
 */

import { Fragment, type ReactNode, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowUpDown, ChevronRight, ChevronDown, Download, Loader2 } from 'lucide-react'
import { formatCurrency, getCodeAtDepth } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Trans } from '@lingui/react/macro'
import { useCommitmentsAggregated } from '@/hooks/useCommitmentsData'
import { buildPaidAggregatedInputs, combineCommitmentsAggregatedNodes } from '@/lib/api/commitments'
import type { CommitmentsFilterInput } from '@/schemas/commitments'
import type { CategoryData } from './CategoryChart'
import { getClassificationName } from '@/lib/classifications'
import {
  getEconomicSubchapterName,
  getEconomicClassificationName,
} from '@/lib/economic-classifications'
import { Button } from '@/components/ui/button'
import {
  type Grouping,
  type DetailLevel,
  type DrillLevel,
  initialDrillLevel,
} from './detail-table-utils'

export type { Grouping, DetailLevel }
export type LocalCommitmentDrill = (parentCode: string, level: DrillLevel, grouping: Grouping) => CategoryData[];

type Props = {
  readonly periodMovements?: boolean
  readonly data: CategoryData[]
  readonly currency?: 'RON' | 'EUR' | 'USD'
  readonly isLoading?: boolean
  /** The rows could not be fetched — distinct from "there are none". */
  readonly isError?: boolean
  readonly onDownload?: () => void
  readonly getSubRows?: LocalCommitmentDrill
  readonly filter?: CommitmentsFilterInput
  readonly grouping: Grouping
  readonly detailLevel: DetailLevel
  readonly onGroupingChange?: (grouping: Grouping, detailLevel: DetailLevel) => void
}

type SubRowData = {
  readonly id: string
  readonly name: string
  readonly budget: number
  readonly committed: number
  readonly paid: number
}

const NEXT_LEVEL: Record<DrillLevel, DrillLevel | null> = {
  subchapter: 'paragraph',
  paragraph: 'economic',
  economic: null,
}

type SortColumn = 'name' | 'budget' | 'committed' | 'percent' | 'paid' | 'unpaid'
type SortDir = 'asc' | 'desc'

const INDENT_CLASS: Record<number, string> = {
  1: 'pl-12',
  2: 'pl-16',
  3: 'pl-20',
  4: 'pl-24',
}

function ExpandedSubRows({
  parentCode,
  level,
  filter,
  currency,
  indentLevel,
  grouping,
  getSubRows,
}: {
  readonly getSubRows?: LocalCommitmentDrill
  readonly parentCode: string
  readonly level: DrillLevel
  readonly filter: CommitmentsFilterInput
  readonly currency: 'RON' | 'EUR' | 'USD'
  readonly indentLevel: number
  readonly grouping: Grouping
}) {
  const [expandedSubRows, setExpandedSubRows] = useState<Set<string>>(new Set())

  const subFilter = useMemo<CommitmentsFilterInput>(
    () => grouping === 'fn'
      ? { ...filter, functional_prefixes: [parentCode] }
      : { ...filter, economic_prefixes: [parentCode] },
    [filter, parentCode, grouping]
  )

  const budgetInput = useMemo(
    () => ({ filter: subFilter, metric: 'CREDITE_BUGETARE_DEFINITIVE' as const, limit: 100 }),
    [subFilter]
  )
  const committedInput = useMemo(
    () => ({ filter: subFilter, metric: 'CREDITE_ANGAJAMENT' as const, limit: 100 }),
    [subFilter]
  )
  const { paidTreasury: paidTreasuryInput, paidNonTreasury: paidNonTreasuryInput } = useMemo(
    () => buildPaidAggregatedInputs({ filter: subFilter, limit: 100 }),
    [subFilter]
  )

  const { data: budgetData, isLoading: isBudgetLoading } = useCommitmentsAggregated(budgetInput, {enabled: getSubRows === undefined})
  const { data: committedData, isLoading: isCommittedLoading } = useCommitmentsAggregated(committedInput, {enabled: getSubRows === undefined})
  const { data: paidTreasuryData, isLoading: isPaidTreasuryLoading } = useCommitmentsAggregated(paidTreasuryInput, {enabled: getSubRows === undefined})
  const { data: paidNonTreasuryData } = useCommitmentsAggregated(paidNonTreasuryInput, {enabled: getSubRows === undefined})

  const isLoading = isBudgetLoading || isCommittedLoading || isPaidTreasuryLoading

  const subRows = useMemo<SubRowData[]>(() => {
    if (getSubRows) return getSubRows(parentCode, level, grouping)
    if (!budgetData || !committedData || !paidTreasuryData) return []

    const paidNodes = combineCommitmentsAggregatedNodes(
      paidTreasuryData.nodes,
      paidNonTreasuryData?.nodes ?? []
    )

    // Leaf level: show the opposite dimension
    if (level === 'economic') {
      if (grouping === 'fn') {
        // fn grouping leaf: show economic codes
        const sumByLeaf = (nodes: typeof budgetData.nodes) => {
          const map = new Map<string, { name: string; amount: number }>()
          for (const n of nodes) {
            const code = n.economic_code ?? 'unknown'
            const name = getEconomicClassificationName(code) ?? n.economic_name ?? n.functional_name
            const existing = map.get(code)
            if (existing) {
              existing.amount += n.amount
            } else {
              map.set(code, { name, amount: n.amount })
            }
          }
          return map
        }

        const budgetMap = sumByLeaf(budgetData.nodes)
        const committedMap = sumByLeaf(committedData.nodes)
        const paidMap = sumByLeaf(paidNodes)

        const allCodes = new Set([...budgetMap.keys(), ...committedMap.keys(), ...paidMap.keys()])
        return Array.from(allCodes).map((code) => ({
          id: code,
          name: budgetMap.get(code)?.name ?? committedMap.get(code)?.name ?? paidMap.get(code)?.name ?? code,
          budget: budgetMap.get(code)?.amount ?? 0,
          committed: committedMap.get(code)?.amount ?? 0,
          paid: paidMap.get(code)?.amount ?? 0,
        })).sort((a, b) => b.budget - a.budget)
      } else {
        // ec grouping leaf: show functional codes
        const sumByLeaf = (nodes: typeof budgetData.nodes) => {
          const map = new Map<string, { name: string; amount: number }>()
          for (const n of nodes) {
            const code = n.functional_code
            const name = getClassificationName(code) ?? n.functional_name
            const existing = map.get(code)
            if (existing) {
              existing.amount += n.amount
            } else {
              map.set(code, { name, amount: n.amount })
            }
          }
          return map
        }

        const budgetMap = sumByLeaf(budgetData.nodes)
        const committedMap = sumByLeaf(committedData.nodes)
        const paidMap = sumByLeaf(paidNodes)

        const allCodes = new Set([...budgetMap.keys(), ...committedMap.keys(), ...paidMap.keys()])
        return Array.from(allCodes).map((code) => ({
          id: code,
          name: budgetMap.get(code)?.name ?? committedMap.get(code)?.name ?? paidMap.get(code)?.name ?? code,
          budget: budgetMap.get(code)?.amount ?? 0,
          committed: committedMap.get(code)?.amount ?? 0,
          paid: paidMap.get(code)?.amount ?? 0,
        })).sort((a, b) => b.budget - a.budget)
      }
    }

    // Intermediate levels: drill into the same dimension hierarchy
    const segmentCount = level === 'subchapter' ? 2 : 3
    const parentNorm = parentCode.replace(/[^0-9.]/g, '')

    if (grouping === 'fn') {
      // fn grouping: drill fn hierarchy
      const sumByFunctionalAtDepth = (nodes: typeof budgetData.nodes) => {
        const map = new Map<string, { name: string; amount: number }>()
        for (const n of nodes) {
          const groupCode = getCodeAtDepth(n.functional_code, segmentCount)
          if (!groupCode.startsWith(parentNorm) || groupCode === parentNorm) continue
          const existing = map.get(groupCode)
          if (existing) {
            existing.amount += n.amount
          } else {
            const name = getClassificationName(groupCode) ?? n.functional_name
            map.set(groupCode, { name, amount: n.amount })
          }
        }
        return map
      }

      const budgetMap = sumByFunctionalAtDepth(budgetData.nodes)
      const committedMap = sumByFunctionalAtDepth(committedData.nodes)
      const paidMap = sumByFunctionalAtDepth(paidNodes)

      const allCodes = new Set([...budgetMap.keys(), ...committedMap.keys(), ...paidMap.keys()])
      return Array.from(allCodes).map((code) => ({
        id: code,
        name: budgetMap.get(code)?.name ?? committedMap.get(code)?.name ?? paidMap.get(code)?.name ?? code,
        budget: budgetMap.get(code)?.amount ?? 0,
        committed: committedMap.get(code)?.amount ?? 0,
        paid: paidMap.get(code)?.amount ?? 0,
      })).sort((a, b) => b.budget - a.budget)
    } else {
      // ec grouping: drill ec hierarchy
      const sumByEconomicAtDepth = (nodes: typeof budgetData.nodes) => {
        const map = new Map<string, { name: string; amount: number }>()
        for (const n of nodes) {
          const rawCode = n.economic_code ?? ''
          const groupCode = getCodeAtDepth(rawCode, segmentCount)
          if (!groupCode.startsWith(parentNorm) || groupCode === parentNorm) continue
          const existing = map.get(groupCode)
          if (existing) {
            existing.amount += n.amount
          } else {
            const name = (segmentCount === 2
              ? getEconomicSubchapterName(groupCode)
              : getEconomicClassificationName(groupCode))
              ?? n.economic_name ?? groupCode
            map.set(groupCode, { name, amount: n.amount })
          }
        }
        return map
      }

      const budgetMap = sumByEconomicAtDepth(budgetData.nodes)
      const committedMap = sumByEconomicAtDepth(committedData.nodes)
      const paidMap = sumByEconomicAtDepth(paidNodes)

      const allCodes = new Set([...budgetMap.keys(), ...committedMap.keys(), ...paidMap.keys()])
      return Array.from(allCodes).map((code) => ({
        id: code,
        name: budgetMap.get(code)?.name ?? committedMap.get(code)?.name ?? paidMap.get(code)?.name ?? code,
        budget: budgetMap.get(code)?.amount ?? 0,
        committed: committedMap.get(code)?.amount ?? 0,
        paid: paidMap.get(code)?.amount ?? 0,
      })).sort((a, b) => b.budget - a.budget)
    }
  }, [getSubRows, budgetData, committedData, paidTreasuryData, paidNonTreasuryData, level, parentCode, grouping])

  // If a functional level returns no rows but we have data, skip to next level
  const nextLevel = NEXT_LEVEL[level]
  const hasData = getSubRows !== undefined || (budgetData && committedData && paidTreasuryData)
  const shouldSkip = hasData && subRows.length === 0 && level !== 'economic' && nextLevel

  const toggleSubRow = (id: string) => {
    setExpandedSubRows((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (isLoading) {
    return (
      <tr>
        <td colSpan={6} className="p-4 bg-muted/50">
          <div className={`flex items-center gap-2 text-sm text-muted-foreground ${INDENT_CLASS[indentLevel] ?? 'pl-8'}`}>
            <Loader2 size={14} className="animate-spin" />
            <Trans>Loading details...</Trans>
          </div>
        </td>
      </tr>
    )
  }

  if (shouldSkip) {
    return (
      <ExpandedSubRows
        parentCode={parentCode}
        level={nextLevel}
        filter={filter}
        currency={currency}
        indentLevel={indentLevel}
        grouping={grouping}
        getSubRows={getSubRows}
      />
    )
  }

  if (subRows.length === 0) {
    return (
      <tr>
        <td colSpan={6} className="p-4 bg-muted/50">
          <div className={`text-sm text-muted-foreground/70 ${INDENT_CLASS[indentLevel] ?? 'pl-8'}`}>
            <Trans>No breakdown available</Trans>
          </div>
        </td>
      </tr>
    )
  }

  const isExpandable = level !== 'economic' && nextLevel !== null

  return (
    <>
      {subRows.map((sub) => {
        const unpaid = sub.committed - sub.paid
        const executionPercent =
          sub.budget > 0 ? Math.round((sub.paid / sub.budget) * 100) : 0
        const isSubExpanded = expandedSubRows.has(sub.id)

        return (
          <Fragment key={`${parentCode}-${level}-${sub.id}`}>
            <tr
              className={`bg-muted/50 border-b border-border/70 ${isExpandable ? 'cursor-pointer hover:bg-muted' : ''}`}
              onClick={isExpandable ? () => toggleSubRow(sub.id) : undefined}
            >
              <td className={`p-4 ${INDENT_CLASS[indentLevel] ?? 'pl-8'} text-foreground text-xs`}>
                <div className="flex items-center gap-1.5">
                  {isExpandable && (
                    isSubExpanded ? (
                      <ChevronDown size={12} className="text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronRight size={12} className="text-muted-foreground shrink-0" />
                    )
                  )}
                  <span className="text-muted-foreground/70 mr-1">{
                    level === 'economic'
                      ? (grouping === 'fn' ? `ec:${sub.id}` : `fn:${sub.id}`)
                      : (grouping === 'fn' ? `fn:${sub.id}` : `ec:${sub.id}`)
                  }</span>
                  <RowName isExpandable={isExpandable} isExpanded={isSubExpanded}>{sub.name}</RowName>
                </div>
              </td>
              <td className="p-4 text-right text-muted-foreground text-xs">
                {formatCurrency(sub.budget, 'compact', currency)}
              </td>
              <td className="p-4 text-right text-foreground text-xs">
                {formatCurrency(sub.committed, 'compact', currency)}
              </td>
              <td className="p-4 text-right">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                    executionPercent > 90
                      ? 'bg-muted text-foreground'
                      : 'bg-muted/50 text-muted-foreground'
                  }`}
                >
                  {executionPercent}%
                </span>
              </td>
              <td className="p-4 text-right text-foreground text-xs">
                {formatCurrency(sub.paid, 'compact', currency)}
              </td>
              <td className="p-4 text-right text-foreground text-xs">
                <div className="flex items-center justify-end gap-1">
                  {unpaid > 0 && (
                    <AlertCircle size={10} className="text-muted-foreground/50" />
                  )}
                  {formatCurrency(unpaid, 'compact', currency)}
                </div>
              </td>
            </tr>
            {isSubExpanded && nextLevel && (
              <ExpandedSubRows
                parentCode={sub.id}
                level={nextLevel}
                filter={filter}
                currency={currency}
                indentLevel={indentLevel + 1}
                grouping={grouping}
        getSubRows={getSubRows}
              />
            )}
          </Fragment>
        )
      })}
    </>
  )
}

function SortIcon({ column, sortCol, sortDir }: {
  readonly column: SortColumn
  readonly sortCol: SortColumn
  readonly sortDir: SortDir
}) {
  if (sortCol !== column) {
    return <ArrowUpDown size={12} className="text-muted-foreground/50 ml-1 inline-block" />
  }
  return (
    <span aria-hidden className="ml-1 text-foreground inline-block">
      {sortDir === 'asc' ? '\u25B2' : '\u25BC'}
    </span>
  )
}

/** The header sorts as a whole; its button gives the keyboard the same click, which bubbles up to it. */
function SortableHeader({ column, sortCol, sortDir, onSort, children }: {
  readonly column: SortColumn
  readonly sortCol: SortColumn
  readonly sortDir: SortDir
  readonly onSort: (column: SortColumn) => void
  readonly children: ReactNode
}) {
  return (
    <th
      className={`px-2 py-3 font-semibold border-b border-border cursor-pointer select-none hover:text-foreground ${column === 'name' ? '' : 'text-right'}`}
      aria-sort={sortCol === column ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
      onClick={() => onSort(column)}
    >
      <button type="button" className="uppercase tracking-wider [text-align:inherit]">
        {children}
      </button>
      <SortIcon column={column} sortCol={sortCol} sortDir={sortDir} />
    </th>
  )
}

/** The name of a row: a button where the row opens. The row takes the click, wherever it falls. */
function RowName({ isExpandable, isExpanded, children }: {
  readonly isExpandable: boolean
  readonly isExpanded: boolean
  readonly children: ReactNode
}) {
  if (!isExpandable) return <span>{children}</span>
  return (
    <button type="button" aria-expanded={isExpanded} className="text-left">
      {children}
    </button>
  )
}

export function DetailTable({
  data,
  currency = 'RON',
  isLoading = false,
  isError = false,
  onDownload,
  periodMovements = false,
  filter,
  grouping,
  detailLevel,
  onGroupingChange,
  getSubRows,
}: Props) {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set())
  const [sortCol, setSortCol] = useState<SortColumn>('budget')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const totals = useMemo(() => {
    return data.reduce(
      (acc, item) => ({
        budget: acc.budget + item.budget,
        committed: acc.committed + item.committed,
        paid: acc.paid + item.paid,
      }),
      { budget: 0, committed: 0, paid: 0 }
    )
  }, [data])

  const totalUnpaid = totals.committed - totals.paid
  const totalExecutionPercent = totals.budget > 0 ? Math.round((totals.paid / totals.budget) * 100) : 0

  // Reset expanded rows when grouping or detail level changes
  useEffect(() => {
    setExpandedRows(new Set())
  }, [grouping, detailLevel])

  const toggleSort = (col: SortColumn) => {
    if (sortCol !== col) {
      setSortCol(col)
      setSortDir('desc')
    } else {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    }
  }

  const sortedData = useMemo(() => {
    const getValue = (item: CategoryData): number | string => {
      switch (sortCol) {
        case 'name': return item.name
        case 'budget': return item.budget
        case 'committed': return item.committed
        case 'percent': return item.budget > 0 ? item.paid / item.budget : 0
        case 'paid': return item.paid
        case 'unpaid': return item.committed - item.paid
      }
    }
    return [...data].sort((a, b) => {
      const va = getValue(a)
      const vb = getValue(b)
      const cmp = typeof va === 'string'
        ? va.localeCompare(vb as string)
        : (va as number) - (vb as number)
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [data, sortCol, sortDir])

  const toggleRow = (id: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  if (isLoading) {
    return (
      <div className="w-full min-w-0 rounded-[28px] border border-border/50 bg-card">
        <div className="p-6 border-b border-border/50 flex justify-between items-center">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-8 w-32" />
        </div>
        <div className="p-4 space-y-2">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    )
  }

  // Checked before the empty case: an unanswered request is not evidence that
  // there are no rows.
  if (isError && (!data || data.length === 0)) {
    return (
      <div className="w-full min-w-0 rounded-[28px] border border-border/50 bg-card">
        <div className="p-6 border-b border-border/50">
          <h3 className="text-lg font-bold text-card-foreground">
            <Trans>Table Detail</Trans>
          </h3>
        </div>
        <div role="alert" className="p-8 text-center text-muted-foreground">
          <Trans>The detail rows could not be loaded</Trans>
        </div>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="w-full min-w-0 rounded-[28px] border border-border/50 bg-card">
        <div className="p-6 border-b border-border/50">
          <h3 className="text-lg font-bold text-card-foreground">
            <Trans>Table Detail</Trans>
          </h3>
        </div>
        <div className="p-8 text-center text-muted-foreground">
          <Trans>No data available</Trans>
        </div>
      </div>
    )
  }

  const canExpand = !!filter

  return (
    <div className="w-full min-w-0 rounded-[28px] border border-border/50 bg-card">
      <div className="px-6 py-4 border-b border-border/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-card-foreground shrink-0">
          <Trans>Table Detail</Trans>
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
            onClick={() => onGroupingChange?.(grouping === 'fn' ? 'ec' : 'fn', detailLevel)}
          >
            {grouping === 'fn' ? <Trans>Switch to Economic</Trans> : <Trans>Switch to Functional</Trans>}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
            onClick={() => onGroupingChange?.(grouping, detailLevel === 'chapter' ? 'detailed' : 'chapter')}
          >
            {detailLevel === 'chapter' ? <Trans>Show Detailed</Trans> : <Trans>Show Chapters</Trans>}
          </Button>
          {onDownload && (
            <Button
              variant="outline"
              size="sm"
              className="h-auto rounded-full px-4 py-2 text-sm font-semibold"
              onClick={onDownload}
            >
              <Download className="mr-1.5 h-4 w-4" />
              <Trans>Download Excel</Trans>
            </Button>
          )}
        </div>
      </div>
      <div className="max-w-[calc(100vw-2rem)] overflow-x-auto sm:max-w-none">
        <table className="w-full min-w-[640px] text-left border-collapse">
          <thead>
            <tr className="bg-muted text-muted-foreground text-xs uppercase tracking-wider">
              <SortableHeader column="name" sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>
                <Trans>Budget Chapter</Trans>
              </SortableHeader>
              <SortableHeader column="budget" sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>
                <Trans>Budget Credits</Trans>
              </SortableHeader>
              <SortableHeader column="committed" sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>
                <Trans>Legal commitments</Trans>
              </SortableHeader>
              <SortableHeader column="percent" sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>
                <Trans>Execution %</Trans>
              </SortableHeader>
              <SortableHeader column="paid" sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>
                <Trans>Payments Made</Trans>
              </SortableHeader>
              <SortableHeader column="unpaid" sortCol={sortCol} sortDir={sortDir} onSort={toggleSort}>
                {periodMovements ? <Trans>Commitments minus payments</Trans> : <Trans>To Pay</Trans>}
              </SortableHeader>
            </tr>
          </thead>
          <tbody className="text-sm">
            {sortedData.map((item, idx) => {
              const unpaid = item.committed - item.paid
              const executionPercent =
                item.budget > 0
                  ? Math.round((item.paid / item.budget) * 100)
                  : 0
              const isExpanded = expandedRows.has(item.id)

              return (
                <Fragment key={item.id}>
                  <tr
                    className={`transition-colors ${
                      canExpand ? 'cursor-pointer' : ''
                    } ${
                      isExpanded ? 'bg-muted' : 'hover:bg-muted'
                    } ${
                      idx !== sortedData.length - 1 || isExpanded ? 'border-b border-border' : ''
                    }`}
                    onClick={canExpand ? () => toggleRow(item.id) : undefined}
                  >
                    <td className="px-2 py-3 font-medium text-card-foreground max-w-[180px] break-words">
                      <div className="flex items-center gap-2">
                        {canExpand && (
                          isExpanded ? (
                            <ChevronDown size={16} className="text-muted-foreground shrink-0" />
                          ) : (
                            <ChevronRight size={16} className="text-muted-foreground shrink-0" />
                          )
                        )}
                        <RowName isExpandable={canExpand} isExpanded={isExpanded}>{item.name}</RowName>
                      </div>
                    </td>
                    <td className="px-2 py-3 text-right text-muted-foreground whitespace-nowrap">
                      {formatCurrency(item.budget, 'compact', currency)}
                    </td>
                    <td className="px-2 py-3 text-right text-foreground whitespace-nowrap">
                      {formatCurrency(item.committed, 'compact', currency)}
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${
                          executionPercent > 90
                            ? 'bg-muted text-foreground'
                            : 'bg-muted/50 text-muted-foreground'
                        }`}
                      >
                        {executionPercent}%
                      </span>
                    </td>
                    <td className="px-2 py-3 text-right text-foreground whitespace-nowrap">
                      {formatCurrency(item.paid, 'compact', currency)}
                    </td>
                    <td className="px-2 py-3 text-right text-foreground whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        {unpaid > 0 && (
                          <AlertCircle size={12} className="text-muted-foreground/50" />
                        )}
                        {formatCurrency(unpaid, 'compact', currency)}
                      </div>
                    </td>
                  </tr>
                  {isExpanded && filter && (
                    <ExpandedSubRows
                      parentCode={item.id}
                      level={initialDrillLevel(item.id)}
                      filter={filter}
                      currency={currency}
                      indentLevel={1}
                      grouping={grouping}
        getSubRows={getSubRows}
                    />
                  )}
                </Fragment>
              )
            })}
          </tbody>
          <tfoot>
            <tr
              className="bg-primary/10 border-t-2 border-border text-sm"
              data-testid="detail-table-total-row"
            >
              <td className="pl-6 pr-2 py-3 text-base font-black text-foreground rounded-bl-[28px]">
                <Trans>Total</Trans>
              </td>
              <td className="px-2 py-3 text-right font-semibold text-foreground" data-testid="detail-table-total-budget">
                {formatCurrency(totals.budget, 'compact', currency)}
              </td>
              <td className="px-2 py-3 text-right font-semibold text-foreground" data-testid="detail-table-total-committed">
                {formatCurrency(totals.committed, 'compact', currency)}
              </td>
              <td className="px-2 py-3 text-right" data-testid="detail-table-total-execution-percent">
                <span className="px-2 py-1 rounded-full text-xs font-medium bg-background text-foreground">
                  {totalExecutionPercent}%
                </span>
              </td>
              <td className="px-2 py-3 text-right font-semibold text-foreground" data-testid="detail-table-total-paid">
                {formatCurrency(totals.paid, 'compact', currency)}
              </td>
              <td className="px-2 py-3 text-right font-semibold text-foreground rounded-br-[28px]" data-testid="detail-table-total-unpaid">
                <div className="flex items-center justify-end gap-1">
                  {totalUnpaid > 0 && (
                    <AlertCircle size={12} className="text-muted-foreground/50" />
                  )}
                  {formatCurrency(totalUnpaid, 'compact', currency)}
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
