import { useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { MemberVotesSearch, ParliamentMember } from '@/schemas/parliament'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import {
  useParliamentMemberVoteActivity,
  useParliamentMemberVotingHistory,
} from '../hooks/use-parliament-data'
import { formatMemberName, getChamberLabel, getRecordTitle } from '../lib/formatting'
import {
  buildMemberVotesFilter,
  countActiveMemberVoteFilters,
} from '../lib/member-votes-filter'
import {
  memberDetailNoticeClassName,
  memberDetailSectionIntroClassName,
  memberDetailSectionTitleClassName,
} from '../lib/member-detail-theme'
import { MemberVoteActivityHeatmap } from './member-vote-activity-heatmap'
import { MemberVoteRecordCard } from './member-vote-record-card'
import { ParliamentInlineLoadError } from './parliament-load-error-page'
import {
  MemberVotesActiveFilters,
  MemberVotesFilterSheet,
  MemberVotesFilterTriggerButton,
  type MemberVotesFilterPatch,
} from './member-votes-filter-sheet'

type Props = {
  readonly member: ParliamentMember
  readonly search: MemberVotesSearch
}

/** Drop `undefined` keys so the committed URL stays minimal. */
function stripUndefined(search: MemberVotesSearch): MemberVotesSearch {
  return Object.fromEntries(
    Object.entries(search).filter(([, value]) => value !== undefined),
  ) as MemberVotesSearch
}

/**
 * Voting-history tab — a per-year activity heatmap + advanced filters over the
 * member's cursor-paged votes. All filter/heatmap state lives in the URL; the
 * heatmap gets the DATE-STRIPPED filter (the server bounds it by year), the list
 * gets the full filter (which resets the infinite query via its query key).
 */
export function MemberVotingTab({ member, search }: Props) {
  const navigate = useNavigate({
    from: '/parlament/membri/$memberId/voturi',
  })
  const [filterOpen, setFilterOpen] = useState(false)
  const memberName = formatMemberName(member.firstName, member.lastName)
  const chamberLabel = getChamberLabel(member.chamber)
  const currentYear = new Date().getFullYear()

  const listFilter = useMemo(
    () => buildMemberVotesFilter(search, member.chamber),
    [search, member.chamber],
  )
  const activityFilter = useMemo(
    () => buildMemberVotesFilter(search, member.chamber, { stripDate: true }),
    [search, member.chamber],
  )

  // availableYears is independent of the `year` argument, so the bootstrap fetch
  // (for the requested year, or the current year) already reveals the full year
  // set; the default heatmap year is the most recent year with matching votes.
  const bootstrap = useParliamentMemberVoteActivity(
    member.memberId,
    search.an ?? currentYear,
    activityFilter,
  )
  const availableYears = bootstrap.data?.availableYears ?? []
  const year =
    search.an ??
    (availableYears.length > 0 ? Math.max(...availableYears) : currentYear)
  const activityQuery = useParliamentMemberVoteActivity(
    member.memberId,
    year,
    activityFilter,
  )
  const activity = activityQuery.data ?? undefined
  const isActivityLoading = bootstrap.isLoading || activityQuery.isLoading

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useParliamentMemberVotingHistory(member.memberId, listFilter)
  // An anonymous visitor reads the first page only (owner, 1 December 2026):
  // past it, and when the API refuses the next page, the votes stay and the
  // sign-in control takes the place of "load more".
  const gate = usePagingGate({ hasMore: hasNextPage, error })

  const pages = data?.pages ?? []
  const votes = pages.flatMap((page) => page?.votes ?? [])
  const total = pages[0]?.total ?? votes.length
  const shown = votes.length
  // The noun follows the total; the counts stay bold and are printed as before.
  const votesNoun = plural(total, { one: 'vot', few: 'voturi', other: 'de voturi' })
  const activeCount = countActiveMemberVoteFilters(search)
  const selectedDay =
    search.from && search.from === search.to ? search.from : undefined

  const commit = (patch: MemberVotesFilterPatch) => {
    void navigate({
      search: stripUndefined({ ...search, ...patch }),
      replace: true,
      resetScroll: false,
    })
  }

  const handleSelectDay = (day: string | null) => {
    if (!day || (search.from === day && search.to === day)) {
      commit({ from: undefined, to: undefined })
      return
    }
    commit({ from: day, to: day })
  }

  const handleClearAll = () =>
    commit({
      from: undefined,
      to: undefined,
      choice: undefined,
      outcome: undefined,
      session: undefined,
    })

  return (
    <div className="space-y-8">
      <div>
        <h2 className={memberDetailSectionTitleClassName}>{t`Istoric voturi`}</h2>
        <p className={memberDetailSectionIntroClassName}>
          <Trans>
            Voturile publicate pentru {memberName} sunt afișate mai jos. Puteți consulta și lista completă de voturi
            din{' '}
            <Link
              to="/parlament/voturi"
              search={withParliamentSiteKeys({ chamber: member.chamber }) as never}
              className="font-semibold text-parliament-fg underline underline-offset-4 hover:text-parliament-link"
            >
              {chamberLabel}
            </Link>
            .
          </Trans>
        </p>
      </div>

      <section className="space-y-4">
        <div>
          <h3 className={memberDetailSectionTitleClassName}>
            {t`Activitatea de vot`}
          </h3>
          <p className={memberDetailSectionIntroClassName}>
            {t`Fiecare pătrat reprezintă o zi; intensitatea arată câte voturi a exprimat parlamentarul. Faceți clic pe o zi pentru a filtra lista.`}
          </p>
        </div>
        <MemberVoteActivityHeatmap
          activity={activity}
          selectedDay={selectedDay}
          onSelectDay={handleSelectDay}
          year={year}
          onSelectYear={(next) => commit({ an: next })}
          isLoading={isActivityLoading}
        />
      </section>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <MemberVotesFilterTriggerButton
            activeCount={activeCount}
            onClick={() => setFilterOpen(true)}
          />
        </div>
        <MemberVotesActiveFilters
          search={search}
          onChange={commit}
          onClearAll={handleClearAll}
        />
      </div>

      <aside className={memberDetailNoticeClassName}>
        <p>
          {t`Alegerea individuală a parlamentarului este afișată alături de rezultatul general al divizării. Faceți clic pe un vot pentru detalii complete.`}
        </p>
      </aside>

      {isLoading ? (
        <Skeleton className="h-48 w-full rounded-none" />
      ) : /* A failed read is not an empty voting record. Only when there is
             nothing to show — a failed background refetch or a failed
             `fetchNextPage` must not blow away the votes already on screen. */
      isError && votes.length === 0 ? (
        <ParliamentInlineLoadError
          title={t`Istoricul de vot nu a putut fi încărcat`}
          description={t`O eroare de citire nu înseamnă că acest parlamentar nu a votat. Reîncearcă; dacă problema persistă, sursa poate fi temporar indisponibilă.`}
          onRetry={() => void refetch()}
        />
      ) : votes.length > 0 ? (
        <div className="space-y-4">
          <p className="border border-parliament-border bg-parliament-surface px-5 py-3 text-sm text-parliament-fg">
            <Trans>
              Afișate <span className="font-bold">{shown}</span> din <span className="font-bold">{total}</span> {votesNoun}
            </Trans>
          </p>
          {votes.map((vote) => (
            <MemberVoteRecordCard
              key={vote.positionKey ?? vote.voteId}
              voteId={vote.voteId}
              chamber={vote.chamber}
              title={getRecordTitle(vote)}
              heldAt={vote.heldAt}
              choice={vote.choice}
              positionStatus={vote.positionStatus}
              divisionNumber={vote.divisionNumber}
              tally={vote.tally}
            />
          ))}
          {gate === 'sign-in' || gate === 'renew' ? (
            <SignInToSeeMore state={gate} className="pt-2" />
          ) : hasNextPage ? (
            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-none border-2 px-6"
                // Until the visitor is known, nothing is read past the first page.
                disabled={isFetchingNextPage || gate !== 'open'}
                onClick={() => {
                  if (gate === 'open') void fetchNextPage()
                }}
              >
                {isFetchingNextPage
                  ? t`Se încarcă…`
                  : t`Încarcă mai multe voturi`}
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-base leading-7 text-parliament-muted">
          {activeCount > 0 ? (
            <Trans>Niciun vot nu corespunde filtrelor selectate.</Trans>
          ) : (
            <Trans>
              Nu există înregistrări de vot publicate pentru acest parlamentar.
            </Trans>
          )}
        </p>
      )}

      <MemberVotesFilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        search={search}
        onChange={commit}
        onClearAll={handleClearAll}
      />
    </div>
  )
}
