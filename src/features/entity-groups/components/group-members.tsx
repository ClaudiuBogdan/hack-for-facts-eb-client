import { useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { plural, t } from '@lingui/core/macro'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { formatNormalizedValue, formatNumber, formatValueWithUnit } from '@/lib/utils'
import type { ReportPeriodInput } from '@/schemas/reporting'
import { groupMemberAmountsQueryOptions, type GroupFilterBase, type GroupIdentity, type GroupMemberFigures } from '../api/group-queries'
import type { GroupView } from '../lib/group-search'
import { GroupSectionError } from './group-messages'

/** Rows shown before „Arată toate": the largest by amount. */
const MEMBERS_COLLAPSED = 8

type MemberRow = {
  readonly cui: string
  readonly name: string
  /** Null: the member has no report of the chosen kind for the period. */
  readonly amounts: GroupMemberFigures | null
}

/** A share in percent with one decimal, through the app's formatter: „43,3%". */
const formatShare = (part: number, whole: number): string | null =>
  whole > 0 && Number.isFinite(part / whole) ? formatValueWithUnit(Math.round((part / whole) * 1000) / 10, '%', 'standard') : null

/** A row's place: known spending first, then an unknown total, then no report. */
const rank = (row: MemberRow): number => (row.amounts === null ? 2 : row.amounts.totalAmount === null ? 1 : 0)

/** The identity list joined with the amounts, by spending; an unknown total after them, a member with no report last, by name. */
function memberRows(identities: readonly GroupIdentity[], amounts: readonly GroupMemberFigures[]): readonly MemberRow[] {
  const byCui = new Map(amounts.map((entry) => [entry.cui, entry]))
  return identities
    .map((identity) => ({ cui: identity.cui, name: identity.name, amounts: byCui.get(identity.cui) ?? null }))
    .sort((a, b) => {
      const order = rank(a) - rank(b)
      if (order !== 0) return order
      const aTotal = a.amounts?.totalAmount ?? null
      const bTotal = b.amounts?.totalAmount ?? null
      return aTotal !== null && bTotal !== null ? bTotal - aTotal : a.name.localeCompare(b.name, 'ro')
    })
}

/** The keys `/entities/$cui` reads for the period, the report kind and the measure, so a member shows the row's figure. */
function memberLinkSearch(view: GroupView, locale: 'ro' | 'en') {
  return {
    year: view.year,
    period: view.periodType,
    ...(view.periodType === 'QUARTER' ? { quarter: view.quarter } : {}),
    ...(view.periodType === 'MONTH' ? { month: view.month } : {}),
    report_type: view.reportType,
    normalization: view.measure,
    ...(locale === 'en' ? { lang: 'en' as const } : {}),
  }
}

type GroupMembersProps = {
  /** The institutions the identity read confirmed, in the address's order. */
  readonly members: readonly GroupIdentity[]
  readonly base: GroupFilterBase
  readonly reportPeriod: ReportPeriodInput
  readonly view: GroupView
  readonly locale: 'ro' | 'en'
  /** At the end of the heading's row; nothing by default. */
  readonly headerAction?: ReactNode
}

/** Who is in the group: the names at once (read on the server), each one's expenses and share when they arrive. */
export function GroupMembers({ members, base, reportPeriod, view, locale, headerAction }: GroupMembersProps) {
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const listRef = useRef<HTMLUListElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  // The list grows above the button and would push the focus off screen: opening moves it to the first new row's
  // link (the browser scrolls it into view); closing keeps it on the button, brought back into view.
  const toggleExpanded = () => {
    flushSync(() => setExpanded(!expanded))
    if (!expanded) listRef.current?.querySelectorAll<HTMLAnchorElement>(':scope > li a')[MEMBERS_COLLAPSED]?.focus()
    else {
      buttonRef.current?.focus()
      buttonRef.current?.scrollIntoView?.({ block: 'nearest' })
    }
  }
  const amounts = useQuery(groupMemberAmountsQueryOptions(base, reportPeriod))
  const count = members.length
  const options = { normalization: base.measure, currency: 'RON' as const, inflation_adjusted: false, show_period_growth: false }
  const rows: readonly MemberRow[] = amounts.data === undefined ? members.map((member) => ({ cui: member.cui, name: member.name, amounts: null })) : memberRows(members, amounts.data)
  const shown = expanded ? rows : rows.slice(0, MEMBERS_COLLAPSED)
  // Only the members' known totals: a row for any other code would make every share wrong, and an unknown one is not 0.
  const memberSet = new Set(members.map((member) => member.cui))
  const groupTotal = (amounts.data ?? []).reduce((sum, entry) => (memberSet.has(entry.cui) && entry.totalAmount !== null ? sum + entry.totalAmount : sum), 0)
  const linkSearch = memberLinkSearch(view, locale)

  return (
    <Card className="rounded-[28px] border-border/50" data-testid="entity-group-members">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle className="text-xl font-black tracking-tight">{t`Instituțiile din grup`}</CardTitle>
          <Badge variant="outline" className="px-3 py-1 font-medium">
            {plural(count, { one: '# instituție', few: '# instituții', other: '# de instituții' })}
          </Badge>
          {headerAction}
        </div>
        <CardDescription className="max-w-3xl text-sm leading-6">
          {t`Fiecare instituție cu cheltuielile raportate pentru perioada selectată și partea ei din cheltuielile grupului.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul ref={listRef} id={listId} className="divide-y divide-border/40" aria-busy={amounts.isPending || undefined}>
          {shown.map((row) => {
            const share = row.amounts?.totalAmount === null || row.amounts?.totalAmount === undefined ? null : formatShare(row.amounts.totalAmount, groupTotal)
            return (
              <li key={row.cui}>
                <Link
                  to="/entities/$cui"
                  params={{ cui: row.cui }}
                  search={linkSearch}
                  className="group flex flex-col gap-1 py-3.5 text-foreground touch-manipulation focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                >
                  <span className="min-w-0 sm:flex-1">
                    <span className="flex items-start gap-2">
                      <span className="min-w-0 text-sm font-semibold leading-snug decoration-2 underline-offset-4 group-hover:text-primary group-hover:underline group-focus-visible:underline">
                        {formatEntityDisplayName(row.name, locale)}
                      </span>
                      <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-primary" aria-hidden="true" />
                    </span>
                    {/* The population comes with the member's row of amounts: with no row it is unknown, never „none". */}
                    {row.amounts === null ? null : (
                      <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                        {row.amounts.population === null ? t`fără populație proprie` : `${formatNumber(row.amounts.population, 'standard')} ${t`locuitori`}`}
                      </span>
                    )}
                  </span>
                  <MemberAmount row={row} share={share} state={amounts.isError ? 'error' : amounts.data === undefined ? 'loading' : 'ready'} measure={base.measure} format={(value) => formatNormalizedValue(value, options, 'compact')} />
                </Link>
              </li>
            )
          })}
        </ul>
        {amounts.isError ? <GroupSectionError text={t`Nu am putut citi sumele instituțiilor din grup.`} onRetry={() => void amounts.refetch()} /> : null}
        {count > MEMBERS_COLLAPSED ? (
          <Button
            ref={buttonRef}
            type="button"
            variant="outline"
            // The scroll margin keeps it clear of the fixed compact header and the phone's bottom bar when scrolled to.
            className="h-auto w-full scroll-my-24 rounded-full px-4 py-2 text-sm font-semibold"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={toggleExpanded}
          >
            {expanded ? t`Arată mai puține` : t`Arată toate cele ${plural(count, { one: '# instituție', few: '# instituții', other: '# de instituții' })}`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}

function MemberAmount({ row, share, state, measure, format }: { readonly row: MemberRow; readonly share: string | null; readonly state: 'loading' | 'error' | 'ready'; readonly measure: GroupFilterBase['measure']; readonly format: (value: number) => string }) {
  if (state === 'loading') return <Skeleton className="h-5 w-32" />
  if (state === 'error') return null
  if (row.amounts === null) return <span className="text-sm text-muted-foreground">{t`fără raport de acest tip`}</span>
  // A report with no total the API can give: no amount and no share, rather than a figure that reads as 0.
  if (row.amounts.totalAmount === null) return null
  const amount = measure === 'per_capita' ? row.amounts.perCapitaAmount : row.amounts.totalAmount
  return (
    <span className="flex items-baseline gap-3 tabular-nums">
      {amount === null ? <span className="text-sm text-muted-foreground">{t`fără sumă pe locuitor`}</span> : <span className="text-sm font-bold">{format(amount)}</span>}
      {share ? <span className="w-12 text-right text-xs text-muted-foreground">{share}</span> : null}
    </span>
  )
}
