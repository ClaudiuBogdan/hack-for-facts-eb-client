import { useId, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { ArrowUpRight } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { formatNormalizedValue, formatNumber } from '@/lib/utils'
import type { GroupIdentity, GroupMemberAmount, ReadState } from './entity-group.data'
import { formatShare, SectionError } from './entity-group.parts'
import type { GroupMeasure } from './entity-group.state'

/** Rows shown before „Arată toate": the largest by amount. */
export const MEMBERS_COLLAPSED = 8

type MemberRow = {
  readonly cui: string
  readonly name: string
  /** Null: the member has no report of the chosen kind for the period. */
  readonly amounts: GroupMemberAmount | null
}

/** The identity list joined with the amounts; a member with no report goes last, the rest by spending. */
export function memberRows(identities: readonly GroupIdentity[], amounts: readonly GroupMemberAmount[]): readonly MemberRow[] {
  const byCui = new Map(amounts.map((entry) => [entry.cui, entry]))
  return identities
    .map((identity) => ({ cui: identity.cui, name: identity.name, amounts: byCui.get(identity.cui) ?? null }))
    .sort((a, b) => {
      if (a.amounts === null || b.amounts === null) return a.amounts === null ? (b.amounts === null ? a.name.localeCompare(b.name, 'ro') : 1) : -1
      return b.amounts.totalAmount - a.amounts.totalAmount
    })
}

function MemberRowSkeleton() {
  return (
    <div className="flex flex-col gap-1.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0 space-y-1.5 sm:flex-1">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3.5 w-28" />
      </div>
      <Skeleton className="h-5 w-32" />
    </div>
  )
}

export function GroupMembersSection({
  identities,
  amounts,
  linkSearch,
  measure,
  headerAction,
}: {
  readonly identities: readonly GroupIdentity[]
  readonly amounts: ReadState<readonly GroupMemberAmount[]>
  /** The period and report keys `/entities/$cui` reads. */
  readonly linkSearch: Readonly<Record<string, unknown>>
  readonly measure: GroupMeasure
  /** At the end of the heading's row; nothing by default. */
  readonly headerAction?: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const count = identities.length
  const countLabel = plural(count, { one: '# instituție', few: '# instituții', other: '# de instituții' })
  const options = { normalization: measure, currency: 'RON' as const, inflation_adjusted: false, show_period_growth: false }
  const rows = amounts.kind === 'ready' ? memberRows(identities, amounts.data) : []
  const shown = expanded ? rows : rows.slice(0, MEMBERS_COLLAPSED)
  const groupTotal = amounts.kind === 'ready' ? amounts.data.reduce((sum, entry) => sum + entry.totalAmount, 0) : 0
  const collapsible = count > MEMBERS_COLLAPSED

  return (
    <Card className="rounded-[28px] border-border/50" data-testid="entity-group-members">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle className="text-xl font-black tracking-tight">{t`Instituțiile din grup`}</CardTitle>
          <Badge variant="outline" className="px-3 py-1 font-medium">
            {countLabel}
          </Badge>
          {headerAction}
        </div>
        <CardDescription className="max-w-3xl text-sm leading-6">
          {t`Fiecare instituție cu cheltuielile raportate pentru perioada selectată și partea ei din cheltuielile grupului.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {amounts.kind === 'loading' ? (
          <div className="divide-y divide-border/40" aria-busy="true">
            {identities.slice(0, MEMBERS_COLLAPSED).map((identity) => (
              <MemberRowSkeleton key={identity.cui} />
            ))}
          </div>
        ) : amounts.kind === 'error' ? (
          <SectionError text={t`Nu am putut citi sumele instituțiilor din grup.`} onRetry={amounts.retry} />
        ) : (
          <ul id={listId} className="divide-y divide-border/40">
            {shown.map((row) => {
              const population = row.amounts?.population ?? null
              const share = row.amounts ? formatShare(row.amounts.totalAmount, groupTotal) : null
              return (
                <li key={row.cui}>
                  <Link
                    to="/entities/$cui"
                    params={{ cui: row.cui }}
                    search={linkSearch as Record<string, unknown>}
                    className="group flex flex-col gap-1 py-3.5 text-foreground touch-manipulation focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <span className="min-w-0 sm:flex-1">
                      <span className="flex items-start gap-2">
                        <span className="min-w-0 text-sm font-semibold leading-snug decoration-2 underline-offset-4 group-hover:text-primary group-hover:underline group-focus-visible:underline">
                          {formatEntityDisplayName(row.name, 'ro')}
                        </span>
                        <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-primary" aria-hidden="true" />
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                        {population === null ? t`fără populație proprie` : t`${formatNumber(population, 'standard')} locuitori`}
                      </span>
                    </span>
                    {row.amounts === null ? (
                      <span className="text-sm text-muted-foreground">{t`fără raport de acest tip`}</span>
                    ) : (
                      <span className="flex items-baseline gap-3 tabular-nums">
                        <span className="text-sm font-bold">{row.amounts.amount === null ? t`fără sumă pe locuitor` : formatNormalizedValue(row.amounts.amount, options, 'compact')}</span>
                        {share ? <span className="w-12 text-right text-xs text-muted-foreground">{share}</span> : null}
                      </span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {collapsible && amounts.kind === 'loading' ? <Skeleton className="h-[38px] w-full rounded-full" /> : null}
        {collapsible && amounts.kind === 'ready' ? (
          <Button
            type="button"
            variant="outline"
            className="h-auto w-full rounded-full px-4 py-2 text-sm font-semibold"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? t`Arată mai puține` : t`Arată toate cele ${count} instituții`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}
