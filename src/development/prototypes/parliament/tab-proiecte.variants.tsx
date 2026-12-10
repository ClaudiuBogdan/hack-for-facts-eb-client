import { useState } from 'react'
import { cn } from '@/lib/utils'
import { MonthStrip, StageTiles } from './tab-proiecte.figures'
import { ActiveChips, FilterGroups, FiltersButton, FiltersSheet, SearchField, SortSelect, TALL, type ChipKey, type FilterGroupKey } from './tab-proiecte.filters'
import { activeFilterCount, isWholeMonth, NO_FILTERS, useBillsChange, useBillsQuestion, useBillsRead } from './tab-proiecte.model'
import { BillsTable, CompactRows, ListBody, ListFoot, ListHead, RowsByDay, SourceLine } from './tab-proiecte.rows'
import { TabPage, useTabSearch } from './tabs.shared'

/**
 * Three designs of the bills list under the shared frame (`TabPage`: the bar, the title, the sentence). The three
 * read the same question from the address and make the same list read; they differ in what a reader meets first.
 *
 *   a  "Registru"   filters beside the rows, compact rows: for finding a bill
 *   b  "Jurnal"     a year of months, then the rows under their day, with what each bill does: for following
 *   c  "Pe stadii"  the five stages with their counts, then a table: for seeing what became of bills
 */

const RAIL_GROUPS: readonly FilterGroupKey[] = ['stage', 'initiator', 'period']
const ALL_GROUPS: readonly FilterGroupKey[] = ['stage', 'initiator', 'period', 'sort']
const BESIDE_TILES_GROUPS: readonly FilterGroupKey[] = ['initiator', 'period', 'sort']
// The search field shows its own words, so they get no chip.
const ALL_CHIPS: readonly ChipKey[] = ['stage', 'initiator', 'period']
const BESIDE_TILES_CHIPS: readonly ChipKey[] = ['initiator', 'period']
const BESIDE_MONTHS_CHIPS: readonly ChipKey[] = ['stage', 'initiator']

/**
 * A. The register. From `lg` the filters stand in a rail beside the rows, pinned under the bar: a click changes the
 * rows beside it and moves nothing above it. On a phone the same groups open in a sheet, and what is set is said in
 * chips under the controls. One read; nothing else is asked of the API.
 */
export function RegisterVariant() {
  const question = useBillsQuestion()
  const change = useBillsChange()
  const read = useBillsRead(question)
  const [sheet, setSheet] = useState(false)
  const count = activeFilterCount(question)
  return (
    <TabPage section="proiecte">
      <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside aria-label="Filtre" className="hidden lg:block">
          <div className="sticky top-16 max-h-[calc(100dvh-5rem)] overflow-y-auto pb-1 pr-1">
            <FilterGroups question={question} onChange={change} groups={RAIL_GROUPS} />
            {count > 0 ? (
              <button type="button" onClick={() => change(NO_FILTERS)} className={cn(TALL, 'mt-2 inline-flex items-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline')}>
                Șterge filtrele
              </button>
            ) : null}
          </div>
        </aside>
        <div className="min-w-0">
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchField value={question.q} onCommit={(q) => change({ q })} className="sm:flex-1" />
            <div className="flex gap-2">
              <FiltersButton count={count} onClick={() => setSheet(true)} className="lg:hidden" />
              <SortSelect question={question} onChange={change} className="min-w-0 flex-1 sm:w-48 sm:flex-none" />
            </div>
          </div>
          <ActiveChips question={question} onChange={change} show={ALL_CHIPS} className="mt-3 lg:hidden" />
          <ListHead read={read} question={question} className="mt-5" />
          <ListBody read={read} question={question} onChange={change}>
            {(data) => <CompactRows bills={data.bills} />}
          </ListBody>
          <ListFoot read={read} question={question} onChange={change} className="mt-3" />
          <SourceLine className="mt-8" />
        </div>
      </div>
      <FiltersSheet open={sheet} onOpenChange={setSheet} question={question} onChange={change} groups={RAIL_GROUPS} total={read.data?.total} estimated={read.data?.totalEstimated} />
    </TabPage>
  )
}

/**
 * B. The journal. First a year of bills by the month of their last step (a month is a filter), then the rows under
 * the day they last moved, each with the bill's own statement of what it regulates and what the last step was.
 * Every filter is in one sheet, on a phone and on a desktop alike; what is set is said in chips.
 */
export function JournalVariant() {
  const question = useBillsQuestion()
  const change = useBillsChange()
  const read = useBillsRead(question)
  const [sheet, setSheet] = useState(false)
  const byDay = question.sort === 'updated_desc' || question.sort === 'updated_asc'
  // A whole month of the year the strip shows is already said by its pressed bar: no chip repeats it.
  const stripYear = useTabSearch().an
  const monthPressed = isWholeMonth(question.from, question.to) && (stripYear === undefined || stripYear === question.from?.slice(0, 4))
  return (
    <TabPage section="proiecte">
      <MonthStrip question={question} onChange={change} />
      <div className="mt-6 flex gap-2">
        <SearchField value={question.q} onCommit={(q) => change({ q })} className="flex-1" />
        <FiltersButton count={activeFilterCount(question)} onClick={() => setSheet(true)} />
      </div>
      <ActiveChips question={question} onChange={change} show={monthPressed ? BESIDE_MONTHS_CHIPS : ALL_CHIPS} className="mt-3" />
      <ListHead read={read} question={question} dateColumn={!byDay} className={cn('mt-5 px-0', byDay && 'pb-4')} />
      <ListBody read={read} question={question} onChange={change} tall>
        {(data) => <RowsByDay bills={data.bills} sort={question.sort} />}
      </ListBody>
      <ListFoot read={read} question={question} onChange={change} className="mt-3" />
      <SourceLine className="mt-8" />
      <FiltersSheet open={sheet} onOpenChange={setSheet} question={question} onChange={change} groups={ALL_GROUPS} total={read.data?.total} estimated={read.data?.totalEstimated} />
    </TabPage>
  )
}

/**
 * C. By stage. The five stages the API tells apart, each with its count for the search and filters as they stand:
 * the page's summary and its first filter. Under them the list is a table from `md` (number, title, stage, last
 * step; the order in the column heads) and compact rows on a phone. The other filters are in a sheet.
 */
export function StagesVariant() {
  const question = useBillsQuestion()
  const change = useBillsChange()
  const read = useBillsRead(question)
  const [sheet, setSheet] = useState(false)
  // The stage is the tiles': the button counts what the sheet holds.
  const inSheet = Number(question.initiator !== undefined) + Number(question.from !== undefined || question.to !== undefined)
  return (
    <TabPage section="proiecte">
      <StageTiles question={question} onChange={change} />
      <div className="mt-3 flex gap-2">
        <SearchField value={question.q} onCommit={(q) => change({ q })} className="flex-1" />
        <FiltersButton count={inSheet} onClick={() => setSheet(true)} />
      </div>
      <ActiveChips question={question} onChange={change} show={BESIDE_TILES_CHIPS} className="mt-3" />
      {/* No count line: the pressed tile carries the count. */}
      <ListBody read={read} question={question} onChange={change}>
        {(data) => <BillsTable bills={data.bills} sort={question.sort} onChange={change} className="mt-4" />}
      </ListBody>
      <ListFoot read={read} question={question} onChange={change} className="mt-3" />
      <SourceLine className="mt-8" />
      <FiltersSheet open={sheet} onOpenChange={setSheet} question={question} onChange={change} groups={BESIDE_TILES_GROUPS} total={read.data?.total} estimated={read.data?.totalEstimated} />
    </TabPage>
  )
}
