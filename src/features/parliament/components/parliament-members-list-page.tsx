import { t } from '@lingui/core/macro'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentMembersListSearch } from '@/schemas/parliament-search'
import { useParliamentFreshness, useParliamentHub } from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { useMembersListUpdate, useParliamentMembersDirectory } from '../hooks/use-parliament-members-list'
import { formatSyncDate } from '../lib/formatting'
import { readMembersListState, type MembersListQuery } from '../lib/members-list-state'
import { MembersChamberSwitch, MembersCountyPicker, MembersGroupPicker, MembersNameSearch } from './parliament-members-list-controls'
import { MembersDirectoryList } from './parliament-members-list-rows'
import { MembersSeatsSection } from './parliament-members-list-seats'
import { ParliamentListSourceLine, PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS } from './parliament-list-kit'

/**
 * Parlamentari (`/parlament/grupuri`; owner, 9 Dec 2026, design A): the groups first, then the list. "Grupuri
 * parlamentare" shows both chambers, each with its hemicycle (a name on every seat) and its groups; "Deputați și
 * senatori" is every mandate of the legislature, with the name, the chamber, the county and the group in one row of
 * controls.
 */

const SECTION_TITLE = 'text-xl font-semibold tracking-tight text-foreground'
const LIST_ID = 'parlament-membri-lista'

export function ParliamentMembersListPage({ search }: { readonly search: ParliamentMembersListSearch }) {
  const state = readMembersListState(search)
  const query: MembersListQuery = { q: state.q, chamber: state.chamber, grup: state.grup, judet: state.judet, page: state.page }
  const hub = useParliamentHub()
  const directory = useParliamentMembersDirectory(query)
  const update = useMembersListUpdate()
  return (
    <>
      <section aria-labelledby="parlament-membri-grupuri">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6">
          <h2 id="parlament-membri-grupuri" className={SECTION_TITLE}>
            {t`Grupuri parlamentare`}
          </h2>
          {/* On a phone the list is two screens down: one tap brings it. */}
          <a href={`#${LIST_ID}`} className={cn(SHOW_MORE_CLASS, 'mt-0 sm:hidden')}>
            {t`Caută un parlamentar`}
            <span aria-hidden="true">&nbsp;↓</span>
          </a>
        </div>
        <div className="mt-4">
          <MembersSeatsSection hub={hub.data} hubState={{ isLoading: hub.isLoading, isError: hub.isError, retry: () => void hub.refetch() }} query={query} />
        </div>
      </section>
      <section aria-labelledby={`${LIST_ID}-title`} id={LIST_ID} className={cn('mt-12', PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS)}>
        <h2 id={`${LIST_ID}-title`} className={SECTION_TITLE}>
          {t`Deputați și senatori`}
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <MembersNameSearch value={state.q} onCommit={(q) => update({ q, page: undefined })} className="w-full lg:w-auto lg:flex-1" />
          <MembersChamberSwitch state={state} className="w-full sm:w-auto" />
          <MembersCountyPicker state={state} ready={hub.data !== undefined || hub.isError} className="flex-1 sm:w-40 sm:flex-none" />
          <MembersGroupPicker state={state} groups={hub.data?.groups} {...(hub.isError && { onRetry: () => void hub.refetch() })} className="flex-1 sm:w-40 sm:flex-none" />
        </div>
        <div className="mt-2">
          <MembersDirectoryList state={state} directory={directory} seats={hub.data?.memberCountByChamber} />
        </div>
      </section>
    </>
  )
}

/**
 * Where the page's figures come from and when the tables were last loaded, in the main page's words: beside the title
 * from `lg`, at the foot of the page on a phone (the frame's slot). The load date is the API's, never the request's.
 */
export function ParliamentMembersListSource() {
  const hub = useParliamentHub()
  const freshness = useParliamentFreshness()
  const locale = useParliamentLocale()
  const legislature = hub.data?.legislature.startYear
  const lastLoaded = freshness.data?.lastLoadedAt
  return (
    <ParliamentListSourceLine>
      {legislature ? `${t`Legislatura ${legislature}`}. ` : null}
      {t`Surse:`} <span className="font-medium text-foreground">cdep.ro</span>, <span className="font-medium text-foreground">senat.ro</span>
      {lastLoaded ? t`, date încărcate la ${formatSyncDate(lastLoaded, locale)}` : null}
    </ParliamentListSourceLine>
  )
}
