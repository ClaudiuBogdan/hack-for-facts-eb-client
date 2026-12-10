import { useRef, useState } from 'react'
import { useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { ParliamentBillsListSearch } from '@/schemas/parliament-search'
import { useBillsList, useBillStatusCounts } from '../hooks/use-bills-list'
import { billsAddressPatch, billsReadSearch, readBillsQuestion, sheetFilterCount, STAGE_STATUS, type BillsPatch, type BillsQuestion } from '../lib/bills-list-question'
import { PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS, useListSearchUpdate } from './parliament-list-kit'
import { BillsActiveChips, BillsFiltersButton, BillsFiltersSheet, BillsSearchField } from './bills-stages-controls'
import { BillsListBody, BillsListFoot, BillsRows, type BillsListRead } from './bills-stages-rows'
import { BillsStageTiles } from './bills-stages-tiles'

/**
 * The bills list, `/parlament/proiecte` (owner, 9 Dec 2026: design C, "by stage"). First the five stages as tiles with
 * their exact counts (`parliamentBillStatusCounts`): the page's summary and its first filter. Then the search and the
 * "Filtre" sheet (initiator, the day of the last step, the order), and the rows: a table from `lg`, compact rows on a
 * phone. The first page opens with 25 rows and grows to 100; later pages need a signed-in reader.
 */
export function BillsStagesList({ search }: { readonly search: ParliamentBillsListSearch }) {
  const question = readBillsQuestion(search)
  const update = useListSearchUpdate()
  const change = (patch: BillsPatch) => update(billsAddressPatch(question, patch))
  const read = useBillsRead(question)
  const counts = useBillStatusCounts(billsReadSearch(question, 1))
  const [sheet, setSheet] = useState(false)
  const rowsTop = useRef<HTMLDivElement>(null)
  // The selection's exact count, once the counts are read: the pressed tile's number, never the list's capped total.
  // Another filter's counts, kept on screen while this one's are read (`keepPreviousData`), are not this list's.
  const ownCounts = counts.isPlaceholderData ? undefined : counts.data
  const exactTotal = ownCounts ? (question.stage ? ownCounts[STAGE_STATUS[question.stage]] : ownCounts.total) : undefined
  return (
    <>
      <BillsStageTiles
        stage={question.stage}
        counts={counts.data}
        pending={counts.isPending}
        failed={counts.isError && counts.data === undefined}
        onChange={change}
        onRetry={() => void counts.refetch()}
      />
      <div className="mt-3 flex gap-2">
        <BillsSearchField value={question.q} onCommit={(q) => change({ q })} className="flex-1" />
        <BillsFiltersButton count={sheetFilterCount(question)} onClick={() => setSheet(true)} />
      </div>
      <BillsActiveChips question={question} onChange={change} className="mt-3" />
      <div ref={rowsTop} className={`mt-4 ${PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS}`}>
        <BillsListBody read={read} question={question} onChange={change}>
          {(data) => <BillsRows bills={data.bills} sort={question.sort} onChange={change} />}
        </BillsListBody>
      </div>
      <BillsListFoot
        read={read}
        question={question}
        exactTotal={exactTotal}
        onChange={change}
        onPageMoved={() => rowsTop.current?.scrollIntoView({ block: 'start' })}
        className="mt-3"
      />
      <BillsFiltersSheet
        open={sheet}
        onOpenChange={setSheet}
        question={question}
        onChange={change}
        total={exactTotal ?? read.data?.total}
        estimated={exactTotal === undefined && (read.data?.totalEstimated ?? false)}
      />
    </>
  )
}

/**
 * The list's read. A reader not signed in is held on the first page (owner, 1 December 2026): a later page is asked
 * for only once the reader is known to be signed in. The last answer stays on screen while the next one is read.
 */
function useBillsRead(question: BillsQuestion): BillsListRead {
  const hold = useHoldLaterPage(question.page > 1)
  const { data, isPending, isPlaceholderData, isFetching, isError, error, refetch } = useBillsList(billsReadSearch(question, hold ? 1 : question.page))
  const gate = usePagingGate({ hasMore: data !== undefined && data.page < data.totalPages, error })
  const refused = isError && isAuthRequired(error) && data === undefined
  const failed = isError && !isAuthRequired(error)
  return {
    data: failed || refused ? undefined : data,
    stale: isPlaceholderData && isFetching,
    pending: isPending && data === undefined,
    failed,
    refused,
    // The first page stands in for the page asked, for a reader known not to be signed in: the page says so.
    held: hold && (gate === 'sign-in' || gate === 'renew'),
    gate,
    retry: () => void refetch(),
  }
}
