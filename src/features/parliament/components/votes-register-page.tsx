import { useMemo, useState } from 'react'
import { t } from '@lingui/core/macro'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useAfterIdle } from '@/hooks/use-after-idle'
import { cn } from '@/lib/utils'
import type { ParliamentSearch } from '@/schemas/parliament'
import type { ParliamentVotesListSearch } from '@/schemas/parliament-search'
import { useListSearchUpdate } from '../hooks/use-list-search-update'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { useVotesRegisterList } from '../hooks/use-votes-register'
import { PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS } from '../lib/parliament-bar'
import { chamberOf, EVERY_FILTER_CLEARED, hasAnyVotesFilter, isGroupedByDay, isGroupPeriodImplied, panelFilterCount, patchToAddress, votesListRead, withGroupRules, type VotesPatch } from '../lib/votes-register'
import { ParliamentHubVoteActivity } from './parliament-hub-vote-activity'
import { ActiveVotesFilters, ChamberSegments, FilterButton, VotesFilterSheet, VotesSearchField } from './votes-register-filters'
import { formatShortDay } from '../lib/votes-register-format'
import { VoteRegister, VoteRows, VotesListEmpty, VotesListFailed, VotesListFoot, VotesListPending } from './votes-register-rows'

/**
 * `/parlament/voturi` in design A, the register by day (owner, 9 Dec 2026): the search, the chamber as four buttons and
 * „Filtre" on the page; the votes under their day and chamber; the twelve-month calendar under the list. Every control
 * replaces the address in place (the address is the list); nothing is written to it on load.
 */

const LIST_ANCHOR_ID = 'voturi-lista'
const BAND_TITLE_CLASS = 'text-2xl font-semibold tracking-tight text-foreground sm:text-3xl'

export function VotesRegisterPage({ search }: { readonly search: ParliamentVotesListSearch }) {
  const read = votesListRead(search)
  const update = useListSearchUpdate()
  const change = (patch: VotesPatch) => update(patchToAddress(withGroupRules(read, patch, new Date())))
  const list = useVotesRegisterList(read)
  const [open, setOpen] = useState(false)
  const onClear = hasAnyVotesFilter(read) ? () => change(EVERY_FILTER_CLEARED) : undefined
  const byChamber = chamberOf(read) === undefined
  return (
    <div>
      <div id={LIST_ANCHOR_ID} className={cn('flex flex-col gap-3 lg:flex-row lg:items-center', PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS)} data-votes-top>
        <div className="flex min-w-0 gap-2 lg:contents">
          <VotesSearchField value={read.q} onCommit={(q) => change({ q })} className="flex-1 lg:order-1" />
          <FilterButton count={panelFilterCount(read)} onClick={() => setOpen(true)} className="lg:order-3" />
        </div>
        <ChamberSegments search={read} change={change} className="lg:order-2" />
      </div>
      <ActiveVotesFilters search={read} change={change} impliedPeriod={isGroupPeriodImplied(search)} className="mt-3" />
      <div className="mt-5" data-votes-list>
        {list.isLoading ? (
          <VotesListPending />
        ) : list.failed ? (
          <VotesListFailed onRetry={list.retry} />
        ) : list.votes.length === 0 ? (
          <VotesListEmpty onClear={onClear} />
        ) : (
          <>
            {isGroupedByDay(read) ? <VoteRegister votes={list.votes} byChamber={byChamber} /> : <VoteRows votes={list.votes} withChamber={byChamber} />}
            <VotesListFoot list={list} />
          </>
        )}
      </div>
      <VotesCalendarBand search={search} change={change} />
      <VotesFilterSheet open={open} onOpenChange={setOpen} search={read} change={change} total={list.total} totalEstimated={list.totalEstimated} />
    </div>
  )
}

/**
 * Today's calendar under the list it filters: its squares count what the list would give, and a day picked there joins
 * the filters (its own link, keeping the page's language) and the page returns to the rows. Drawn after the first idle
 * moment: it reads the reader's clock, so it takes no part in hydration.
 */
function VotesCalendarBand({ search, change }: { readonly search: ParliamentVotesListSearch; readonly change: (patch: VotesPatch) => void }) {
  const ready = useAfterIdle()
  const locale = useParliamentLocale()
  const read = votesListRead(search)
  // The filters in force, as the address holds them: never `page`, and the page size only when the address sets one.
  const { pageSize: _pageSize, ...filters } = read
  const key = JSON.stringify(filters) + String(search.pageSize ?? '')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the filters' content; `filters` is a new object each render.
  const daySearch = useMemo<ParliamentSearch>(() => (search.pageSize ? { ...filters, pageSize: search.pageSize } : filters), [key])
  const day = read.from && read.from === read.to ? read.from : undefined
  const dayText = day ? formatShortDay(day, locale) : undefined
  return (
    <section aria-labelledby="voturi-calendar" className="mt-12 border-t pt-8">
      <h2 id="voturi-calendar" className={BAND_TITLE_CLASS}>
        {t`Când a votat Parlamentul`}
      </h2>
      <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-muted-foreground">{t`Voturile din plen pe zile, în ultimele 12 luni, cu filtrele de mai sus. Alege o zi ca să îi vezi voturile.`}</p>
      <div className="mt-5" data-votes-calendar>
        {ready ? (
          <ParliamentHubVoteActivity
            daySearch={daySearch}
            onSelectDay={() => document.getElementById(LIST_ANCHOR_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            cta={
              dayText ? (
                <button type="button" onClick={() => change({ from: undefined, to: undefined })} className="mt-4 inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground hover:bg-muted sm:min-h-9">
                  {t`Renunță la ziua aleasă (${dayText})`}
                </button>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">{t`Ziua aleasă se adaugă la filtre; celelalte rămân active.`}</p>
              )
            }
          />
        ) : (
          <HubPending rows={4} />
        )}
      </div>
    </section>
  )
}
