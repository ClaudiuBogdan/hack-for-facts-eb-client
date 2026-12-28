import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import type { HubFact } from '@/features/statistics/components/hub/hub-figures'
import type { BillCurrentLocation } from '@/schemas/parliament'
import { formatParliamentVoteDay } from '../lib/freshness-format'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import { hubBillStatusCountsQuery, hubPromulgatedLawsQuery, hubVotesCountSearch, parliamentVotesQuery } from './parliament-hub-queries'
import { useParliamentLocale } from './use-parliament-locale'

/**
 * The main page's three figures (owner, 10 and 26 Dec 2026), each exact, the first two linked to the list that shows them:
 *
 *   votes   the plenary votes of all chambers since the window's first day, printed only when the server says the
 *           count is exact (`totalEstimated === false`; it caps at 10,000 and says so)
 *   bills   the bills still in progress whose last step falls in the window
 *           (`parliamentBillStatusCounts(filter: { lastEventDate: { gte } }).inProgress`)
 *
 *   laws    the laws promulgated in the window, with those that have no day of promulgation under it. No link: the
 *           bills list counts bills by their last step, so it would show another number. It joins the other two when
 *           it answers and never holds them
 *
 * The window's first day comes from the route's loader, never from a clock here.
 */

/** The bills list's address value for "in progress" (`STAGE_TO_ADDRESS.lucru` in `bills-list-question.ts`). */
const IN_PROGRESS_ADDRESS: BillCurrentLocation = 'camera'

export type ParliamentMainFigures =
  /** A read is still pending. */
  | { readonly state: 'pending'; readonly retry: () => void }
  /** At least one figure to print. */
  | { readonly state: 'ready'; readonly facts: readonly HubFact[]; readonly retry: () => void }
  /** Nothing to print because a read failed: say so, with a retry. */
  | { readonly state: 'failed'; readonly retry: () => void }
  /** Every read answered and none gave an exact figure: print nothing. */
  | { readonly state: 'empty'; readonly retry: () => void }

function linkTo(to: '/parlament/voturi' | '/parlament/proiecte', own: Readonly<Record<string, string>>): HubFact['link'] {
  return function FigureLink(label: ReactNode, className: string) {
    return (
      <Link to={to} search={withParliamentSiteKeys(own) as never} className={className}>
        {label}
      </Link>
    )
  }
}

export function useParliamentMainFigures(windowStart: string): ParliamentMainFigures {
  const locale = useParliamentLocale()
  // `from` only: no chamber is all chambers, joint sittings included.
  const votes = useQuery(parliamentVotesQuery(hubVotesCountSearch(windowStart)))
  const bills = useQuery(hubBillStatusCountsQuery(windowStart))
  const laws = useQuery(hubPromulgatedLawsQuery(windowStart))
  const retry = () => {
    if (votes.isError) void votes.refetch()
    if (bills.isError) void bills.refetch()
    if (laws.isError) void laws.refetch()
  }
  if (votes.isPending || bills.isPending) return { state: 'pending', retry }

  const facts: HubFact[] = []
  const voteTotal = votes.data?.total
  if (voteTotal !== undefined && votes.data?.totalEstimated === false) {
    const sinceText = formatParliamentVoteDay(windowStart, locale) ?? windowStart
    facts.push({
      key: 'votes',
      value: voteTotal,
      digits: 0,
      label: t`Voturi în plen în ultimele 12 luni`,
      note: t`de la ${sinceText}`,
      link: linkTo('/parlament/voturi', { from: windowStart }),
    })
  }
  const counts = bills.data
  if (counts) {
    facts.push({
      key: 'bills',
      value: counts.in_progress,
      digits: 0,
      label: t`Proiecte în dezbatere cu activitate în ultimele 12 luni`,
      note: plural(counts.total, {
        one: 'din # proiect cu o etapă nouă',
        few: 'din # proiecte cu o etapă nouă',
        other: 'din # de proiecte cu o etapă nouă',
      }),
      link: linkTo('/parlament/proiecte', { from: windowStart, billLocation: IN_PROGRESS_ADDRESS }),
    })
  }
  if (laws.data) {
    const { withoutDate } = laws.data
    facts.push({
      key: 'laws',
      value: laws.data.laws,
      digits: 0,
      label: t`Legi promulgate în ultimele 12 luni`,
      note:
        withoutDate > 0
          ? plural(withoutDate, {
              one: 'încă o lege nu are ziua promulgării',
              few: 'alte # legi nu au ziua promulgării',
              other: 'alte # de legi nu au ziua promulgării',
            })
          : null,
      link: (label) => label,
    })
  }
  if (facts.length > 0) return { state: 'ready', facts, retry }
  return { state: votes.isError || bills.isError || laws.isError ? 'failed' : 'empty', retry }
}
