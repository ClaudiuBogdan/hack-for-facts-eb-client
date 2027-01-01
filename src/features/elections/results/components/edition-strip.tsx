import { useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'
import type { ElectionFamily } from '@/schemas/elections-catalog'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { HATCH } from '../../analytics/lib/map-shades'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { EVENT_SEARCH } from '../../front-door/lib/front-door'
import type { Edition } from '../hooks/use-editions'
import type { Contender } from '../lib/contenders'
import { ResultLoading } from './result-frame'

/**
 * Every election of the same kind as columns, oldest first: who came first and how much they took. The page's way to the
 * other years, open on the one being read. A year whose read has not arrived, or failed, is still a link.
 */

function captionOf(family: ElectionFamily): string {
  if (family === 'presidential') return t`Cine a avut cele mai multe voturi în ultimul tur, la fiecare alegere`
  if (family === 'local') return t`Cine a câștigat cele mai multe primării, la fiecare alegere`
  if (family === 'referendum') return t`Răspunsul cu cele mai multe voturi la prima întrebare, la fiecare referendum`
  return family === 'parliamentary' ? t`Cine a avut cele mai multe voturi la Cameră, la fiecare alegere` : t`Cine a avut cele mai multe voturi, la fiecare alegere`
}

/** A candidate by the last name, a list by its own: a column has room for one word. */
const shortName = (row: Contender) => (row.party || row.line === 'ind' ? (row.name.split(' ').pop() ?? row.name) : row.name)

const wordOf = (edition: Edition): string => {
  if (edition.state === 'annulled') return t`anulat`
  if (edition.state === 'local') return t`local`
  if (edition.leader) return shortName(edition.leader)
  return edition.state === 'pending' ? '…' : t`rezultate`
}

const LOWEST = 8

export function EditionStrip({ family, editions, listing, current, onRetry }: {
  readonly family: ElectionFamily
  readonly editions: readonly Edition[]
  /** Whether the other years are known at all. */
  readonly listing: 'ready' | 'pending' | 'error'
  readonly current: string
  readonly onRetry: (() => void) | null
}) {
  const format = useAnalyticsFormat()
  const strip = useRef<HTMLUListElement>(null)
  // On a phone the strip opens on the year being read, not on 1990.
  useEffect(() => {
    const list = strip.current
    const here = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (list && here) list.scrollLeft = here.offsetLeft - list.offsetLeft - (list.clientWidth - here.offsetWidth) / 2
  }, [current, editions.length])
  if (listing !== 'ready') {
    return (
      <div className="border-b bg-muted/20">
        <RuledFrame className="py-5">
          {/* The strip's own height: the page under it keeps its place when the years arrive. */}
          {listing === 'pending' ? (
            <ResultLoading className="h-36" />
          ) : (
            <ElectionsLoadError onRetry={() => onRetry?.()}>
              <Trans>Lista celorlalte alegeri nu s-a încărcat.</Trans>
            </ElectionsLoadError>
          )}
        </RuledFrame>
      </div>
    )
  }
  if (editions.length < 2) return null
  const measured = editions.some((edition) => edition.state === 'pending' || edition.part !== null)
  // The largest share fills the height, so the differences show.
  const tallest = Math.max(0.01, ...editions.map((edition) => edition.part ?? 0))
  return (
    <nav aria-label={t`Celelalte ediții`} className="border-b bg-muted/20">
      <RuledFrame className="py-5">
        <p className="mb-3 text-xs text-muted-foreground">{captionOf(family)}</p>
        <ul ref={strip} className="-mx-1.5 flex snap-x items-start gap-1 overflow-x-auto pb-1">
          {editions.map((edition) => {
            const here = edition.eventKey === current
            const { leader, part } = edition
            return (
              <li key={edition.eventKey} className="min-w-[4.75rem] flex-1 snap-start">
                <Link
                  to="/alegeri/$electionKey"
                  params={{ electionKey: edition.eventKey }}
                  search={EVENT_SEARCH}
                  aria-current={here ? 'page' : undefined}
                  title={leader?.name}
                  className={cn('flex flex-col px-1.5 pb-2 pt-1 text-sm transition-colors hover:bg-muted/60', here && 'bg-background ring-1 ring-inset ring-foreground')}
                >
                  {measured ? (
                    <span className="flex h-14 items-end" aria-hidden="true">
                      {leader && part !== null ? (
                        <span className={cn('w-full rounded-t-[3px]', edition.invalid ? HATCH : leader.paint.swatch)} style={{ height: `${Math.max(LOWEST, (100 * part) / tallest)}%` }} />
                      ) : edition.state === 'annulled' ? (
                        <span className={cn('h-1/2 w-full rounded-t-[3px]', HATCH)} />
                      ) : (
                        <span className={cn('w-full', edition.state === 'pending' ? 'h-1/2 animate-pulse bg-muted' : 'h-px bg-border')} />
                      )}
                    </span>
                  ) : null}
                  <span className={cn('mt-1.5 tabular-nums text-foreground', here && 'font-semibold')}>{edition.label}</span>{' '}
                  <span className="break-words text-xs text-muted-foreground">{family === 'referendum' && edition.state === 'none' ? null : wordOf(edition)}</span>{' '}
                  {part !== null ? <span className="text-xs tabular-nums text-muted-foreground">{format.pct(part, 0)}</span> : null}{' '}
                  {edition.bySeats ? <span className="text-xs text-muted-foreground">{t`după mandate`}</span> : null}
                  {edition.invalid ? <span className="text-xs text-muted-foreground">{t`nevalidat`}</span> : null}
                </Link>
              </li>
            )
          })}
        </ul>
        {onRetry ? (
          <ElectionsLoadError onRetry={onRetry}>
            <Trans>Rezultatele unor ani nu s-au încărcat.</Trans>
          </ElectionsLoadError>
        ) : null}
      </RuledFrame>
    </nav>
  )
}

/** The election before and the one after, at the foot of the page. */
export function EditionNeighbours({ editions, current }: { readonly editions: readonly Edition[]; readonly current: string }) {
  const at = editions.findIndex((edition) => edition.eventKey === current)
  const before = at > 0 ? editions[at - 1] : undefined
  const after = at >= 0 ? editions[at + 1] : undefined
  if (!before && !after) return null
  const link = 'inline-flex min-h-11 items-center gap-1.5 font-medium underline-offset-4 hover:underline'
  return (
    <RuledFrame className="py-6">
      <nav aria-label={t`Ediția anterioară și următoare`} className="flex justify-between gap-6 text-sm">
        {before ? (
          <Link to="/alegeri/$electionKey" params={{ electionKey: before.eventKey }} search={EVENT_SEARCH} className={link}>
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {before.label}
          </Link>
        ) : (
          <span />
        )}
        {after ? (
          <Link to="/alegeri/$electionKey" params={{ electionKey: after.eventKey }} search={EVENT_SEARCH} className={link}>
            {after.label}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </nav>
    </RuledFrame>
  )
}
