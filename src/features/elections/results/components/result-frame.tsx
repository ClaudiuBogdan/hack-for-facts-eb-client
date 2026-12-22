import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'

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
}

const FIGURE_COLUMNS: Readonly<Record<number, string>> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

export function ResultFigures({ figures }: { readonly figures: readonly ResultFigure[] }) {
  if (figures.length === 0) return null
  return (
    <dl className={cn('grid border-y', FIGURE_COLUMNS[figures.length])}>
      {figures.map((figure, index) => (
        <div key={figure.key} className={cn('flex min-w-0 flex-col px-3 py-3 first:pl-0 sm:px-4', index > 0 && 'border-l')}>
          <dt className="order-2 mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">{figure.label}</dt>
          <dd className="order-1 text-xl font-semibold tabular-nums tracking-tight text-foreground sm:text-3xl">{figure.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function ResultBand({ id, title, lede, children }: { readonly id: string; readonly title: ReactNode; readonly lede?: ReactNode; readonly children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titlu`} className="scroll-mt-16 border-b">
      <RuledFrame className="py-12 sm:py-16">
        <h2 id={`${id}-titlu`} className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h2>
        {lede ? <p className="mt-2 max-w-[60ch] text-base text-muted-foreground">{lede}</p> : null}
        <div className="mt-8">{children}</div>
      </RuledFrame>
    </section>
  )
}
