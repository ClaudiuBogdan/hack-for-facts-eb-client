import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'
import { SuspectMark } from '../../analytics/components/analytics-charts'

/** The frame the result pages share: the way here, the figures under a sentence, a band, a closed record. */

const TRAIL_LINK = '-my-3 inline-block py-3 transition-colors hover:text-foreground'

/** „Acasă / Alegeri / <the election>": the page itself is named right under it. */
export function ResultTrail({ event }: { readonly event?: { readonly electionKey: string; readonly name: ReactNode; readonly ballotDate?: string } }) {
  const separator = (
    <span aria-hidden="true" className="mx-2 text-muted-foreground/50">
      /
    </span>
  )
  return (
    <nav aria-label={t`Ești aici`} className="text-sm text-muted-foreground">
      <Link to="/" className={TRAIL_LINK}>
        {t`Acasă`}
      </Link>
      {separator}
      <Link to="/alegeri" className={TRAIL_LINK}>
        {t`Alegeri`}
      </Link>
      {event ? (
        <>
          {separator}
          <Link
            to="/alegeri/$electionKey"
            params={{ electionKey: event.electionKey }}
            // Every key written: the root's search passes through, so an omitted key would carry over.
            search={{ data: event.ballotDate, functie: undefined, total: undefined, zona: undefined, arie: undefined, judet: undefined, pagina: undefined }}
            className={TRAIL_LINK}
          >
            {event.name}
          </Link>
        </>
      ) : null}
    </nav>
  )
}

export interface ResultFigure {
  readonly key: string
  readonly value: string
  readonly label: string
  /** A known defect behind the figure. */
  readonly suspect?: boolean
}

const FIGURE_COLUMNS: Readonly<Record<number, string>> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

export function ResultFigures({ figures }: { readonly figures: readonly ResultFigure[] }) {
  if (figures.length === 0) return null
  return (
    <dl className={cn('grid border-y', FIGURE_COLUMNS[figures.length])}>
      {figures.map((figure, index) => (
        <div key={figure.key} className={cn('flex min-w-0 flex-col px-2 py-3 first:pl-0 sm:px-4', index > 0 && 'border-l')}>
          <dt className="order-2 mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">
            {figure.label}
            {figure.suspect ? <SuspectMark /> : null}
          </dt>
          <dd className={cn('order-1 whitespace-nowrap font-semibold tabular-nums tracking-tight text-foreground sm:text-3xl', figures.length > 2 ? 'text-lg' : 'text-xl')}>{figure.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A part of the page still being read: its room is kept, and a screen reader hears it. */
export function ResultLoading({ className }: { readonly className?: string }) {
  return (
    <p role="status" className={cn('animate-pulse bg-muted/40', className)}>
      <span className="sr-only">{t`Se încarcă`}</span>
    </p>
  )
}

export function ResultBand({ id, title, lede, aside, children }: { readonly id: string; readonly title: ReactNode; readonly lede?: ReactNode; readonly aside?: ReactNode; readonly children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titlu`} className="scroll-mt-16 border-b">
      <RuledFrame className="py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="min-w-0">
            <h2 id={`${id}-titlu`} className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h2>
            {lede ? <p className="mt-2 max-w-[60ch] text-base text-muted-foreground">{lede}</p> : null}
          </div>
          {aside}
        </div>
        <div className="mt-8">{children}</div>
      </RuledFrame>
    </section>
  )
}
