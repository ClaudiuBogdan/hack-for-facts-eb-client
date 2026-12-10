import { useSyncExternalStore, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { parliamentBillStatusCountsQuery } from '@/features/parliament/hooks/use-bills-list'
import { parliamentVotesQuery } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentLocale } from '@/features/parliament/hooks/use-parliament-locale'
import { formatParliamentVoteDay } from '@/features/parliament/lib/freshness-format'
import { withParliamentSiteKeys } from '@/features/parliament/lib/parliament-list-address'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { cn } from '@/lib/utils'

/**
 * The head's figures (owner, 10 Dec 2026: "some cool or important stats that we can load fast"). Two reads, each
 * timed under 250 ms against the dev API, each exact:
 *
 *   votes      `parliamentVotes(filter: { voteDate: { gte } }, first: 1) { total totalEstimated }`
 *   bills      `parliamentBillStatusCounts(filter: { lastEventDate: { gte } })`
 *
 * `gte` is today, in Bucharest, minus twelve months. It is a day, not a clock, and in this prototype it is read only
 * after hydration (the server's snapshot is `null`), so the server and the browser never draw two different windows.
 * The all-time "in progress" count is left out on purpose: old bills stay "in progress" for decades.
 */

const BUCHAREST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Today in Bucharest minus twelve months, `YYYY-MM-DD`; 29 February falls back to the 28th. */
export function twelveMonthsBefore(today: Date): string {
  const [year = 0, month = 1, day = 1] = BUCHAREST_DAY.format(today).split('-').map(Number)
  const lastDay = new Date(Date.UTC(year - 1, month, 0)).getUTCDate()
  return `${String(year - 1)}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`
}

const noSubscription = () => () => {}

/** The window's first day, in the browser only: `null` on the server and while hydrating. */
function useWindowStart(): string | null {
  return useSyncExternalStore(
    noSubscription,
    () => twelveMonthsBefore(new Date()),
    () => null,
  )
}

type FiguresRead = {
  /** Undefined while a read is pending (or the window is not known yet). */
  readonly facts: readonly HubFact[] | undefined
  /** Every read failed: nothing to show, and a retry. */
  readonly failed: boolean
  readonly retry: () => void
}

function linkTo(to: '/parlament/voturi' | '/parlament/proiecte', own: Readonly<Record<string, string>>): HubFact['link'] {
  return function FigureLink(label: ReactNode, className: string) {
    return (
      <Link to={to} search={withParliamentSiteKeys(own) as never} className={className}>
        {label}
      </Link>
    )
  }
}

/** The two figures, each from its read; one that failed or is not exact is left out, never printed as 0. */
export function useMainHeadFigures(): FiguresRead {
  const since = useWindowStart()
  const locale = useParliamentLocale()
  // `from` only: no chamber is all chambers, joint sittings included. Nothing is asked before the window is known.
  const votes = useQuery({ ...parliamentVotesQuery({ from: since ?? '', pageSize: 1 }), enabled: since !== null })
  const bills = useQuery({ ...parliamentBillStatusCountsQuery({ from: since ?? '' }), enabled: since !== null })
  const retry = () => {
    void votes.refetch()
    void bills.refetch()
  }
  if (!since) return { facts: undefined, failed: false, retry }
  const sinceText = formatParliamentVoteDay(since, locale) ?? since
  const pending = (votes.isPending && !votes.isError) || (bills.isPending && !bills.isError)
  if (pending) return { facts: undefined, failed: false, retry }
  const facts: HubFact[] = []
  const voteTotal = votes.data?.total
  // Printed only when the server says the count is exact (it caps at 10,000 and says so).
  if (voteTotal !== undefined && votes.data?.totalEstimated === false) {
    facts.push({
      key: 'votes',
      value: voteTotal,
      digits: 0,
      label: t`Voturi în plen în ultimele 12 luni`,
      note: t`de la ${sinceText}`,
      link: linkTo('/parlament/voturi', { from: since }),
    })
  }
  const counts = bills.data
  if (counts) {
    facts.push({
      key: 'laws',
      value: counts.promulgated,
      digits: 0,
      label: t`Legi promulgate în ultimele 12 luni`,
      note: plural(counts.total, {
        one: 'din # proiect cu o etapă nouă',
        few: 'din # proiecte cu o etapă nouă',
        other: 'din # de proiecte cu o etapă nouă',
      }),
      link: linkTo('/parlament/proiecte', { from: since, billLocation: 'promulgat' }),
    })
  }
  return { facts, failed: facts.length === 0, retry }
}

/** The figures in the hubs' band, or their pending and failed states (`HubPending`, `HubLoadError`). */
export function MainHeadFigures({ read, className, pendingClassName }: { readonly read: FiguresRead; readonly className?: string; readonly pendingClassName?: string }) {
  const { i18n } = useLingui()
  if (read.facts && read.facts.length > 0) return <HubFiguresBand facts={read.facts} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow className={className} />
  if (read.failed) {
    return (
      <div className={cn('px-5 py-6', pendingClassName)}>
        <HubLoadError onRetry={read.retry} />
      </div>
    )
  }
  return (
    <div className={cn('px-5 py-6', pendingClassName)} aria-busy="true">
      <p className="sr-only" role="status">
        {t`Se încarcă cifrele Parlamentului…`}
      </p>
      <HubPending rows={3} />
    </div>
  )
}
