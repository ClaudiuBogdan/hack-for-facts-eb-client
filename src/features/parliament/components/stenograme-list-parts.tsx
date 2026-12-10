import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { CalendarDays, ChevronDown, ExternalLink } from 'lucide-react'
import { Trans } from '@lingui/react/macro'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import type { PagingGateState } from '@/components/auth/use-paging-gate'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import { stenogramChamberLabel } from '../lib/stenogram-presentation'
import { toMarkChamber } from '../lib/stenograme-labels'
import { ChamberMark } from './parliament-list-kit'

/**
 * The Stenograme list's shared parts (design B, 9 Dec 2026): the line over the rows, the note about the data, the
 * official-source link, the chamber's mark, and the list's states, each said as itself.
 */

export const STENOGRAME_LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
export const STENOGRAME_CALENDAR_ID = 'stenograme-calendar'

/** Which assembly sat: the kit's neutral mark, or the API's name in plain text for a chamber the marks do not name. */
export function AssemblyMark({ chamber, className }: { readonly chamber: string | undefined; readonly className?: string }) {
  const mark = toMarkChamber(chamber)
  if (mark) return <ChamberMark chamber={mark} className={className} />
  return <span className={cn('text-sm text-foreground/80', className)}>{stenogramChamberLabel(chamber)}</span>
}

/** What the list holds and how to read it: the one place for the caveats, behind the info button. */
function AboutNote() {
  return (
    <HubInfoNote label={t`Despre stenograme`}>
      <p>
        <Trans>
          Fiecare ședință se poate citi integral, în ordinea din stenograma oficială. Treceți la intervenții dacă vă interesează cine a spus ceva anume, indiferent de ședință.
        </Trans>
      </p>
      <p>
        <Trans>
          Nu toate ședințele au stenograma publicată. Unde scrie „Doar linkul oficial”, păstrăm ședința și adresa ei la sursă, dar textul dezbaterii nu este servit aici; nu
          înseamnă că ședința nu a avut loc.
        </Trans>
      </p>
      <p>
        <Trans>
          O ședință comună păstrată de ambele camere apare o singură dată; celelalte capturi ale ei se deschid din rândul ei. O zi fără ședință într-o coloană nu înseamnă că acea
          cameră nu s-a întrunit.
        </Trans>
      </p>
      <p>
        <Trans>Linkurile către senat.ro deschid lista stenogramelor Senatului, nu ședința exactă. Un total „peste 10.000” este o estimare.</Trans>
      </p>
      <p>
        <Trans>Calendarul numără zilele cu intervenții consemnate: o ședință păstrată doar ca link oficial nu apare în el.</Trans>
      </p>
    </HubInfoNote>
  )
}

/** The line over the rows: how many the filters leave, the calendar's opener, the note about the data. */
export function StenogrameHeadLine({ children, calendar }: { readonly children: ReactNode; readonly calendar?: { readonly open: boolean; readonly onToggle: () => void } }) {
  return (
    <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
      <p aria-live="polite" className="min-w-0 text-sm text-muted-foreground" data-steno-count>
        {children}
      </p>
      <div className="flex shrink-0 items-center gap-1">
        {calendar ? (
          <button
            type="button"
            aria-expanded={calendar.open}
            aria-controls={STENOGRAME_CALENDAR_ID}
            onClick={calendar.onToggle}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <CalendarDays aria-hidden="true" className="size-4" />
            {/* On a phone the icon alone, so the count beside it keeps one line. */}
            <span className="sr-only sm:not-sr-only">
              <Trans>Calendar</Trans>
            </span>
            <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', calendar.open && 'rotate-180')} />
          </button>
        ) : null}
        <AboutNote />
      </div>
    </div>
  )
}

/** The official source, leaving the site: an icon, named for a screen reader; a 44 px target. */
export function StenogrameSourceLink({ href, label, note, className }: { readonly href: string; readonly label: string; readonly note?: string; readonly className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={note ?? label}
      className={cn('flex min-h-11 min-w-11 shrink-0 items-center justify-center px-1 text-muted-foreground transition-colors hover:text-foreground', className)}
    >
      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">{`${label} ${t`(se deschide într-o filă nouă)`}`}</span>
    </a>
  )
}

/** Rows not read yet, in the height the rows will take. */
export function StenogrameListPending({ rows = 8, label }: { readonly rows?: number; readonly label: string }) {
  return (
    <div className={cn('mt-6', STENOGRAME_LIST_CLASS)} aria-busy="true" aria-label={label} data-steno-pending>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex min-h-11 items-center gap-4 px-1 py-2">
          <span className="h-4 w-28 animate-pulse rounded-sm bg-muted/60" />
          <span className="hidden h-4 w-40 animate-pulse rounded-sm bg-muted/60 sm:block" />
          <span className="h-4 flex-1 animate-pulse rounded-sm bg-muted/60" />
        </div>
      ))}
    </div>
  )
}

/** A read that failed, said as itself (never as "no results"), with the retry where one can help. */
export function StenogrameListFailed({ title, onRetry, children }: { readonly title: string; readonly onRetry?: () => void; readonly children?: ReactNode }) {
  return (
    <div role="alert" className="mt-6 space-y-3 border-y py-5 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{title}</p>
      {children}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9"
        >
          <Trans>Încearcă din nou</Trans>
        </button>
      ) : null}
    </div>
  )
}

export function StenogrameListEmpty({ children, onClear }: { readonly children: ReactNode; readonly onClear?: () => void }) {
  return (
    <div className="mt-6 border-y py-5 text-sm text-muted-foreground">
      <p>{children}</p>
      {onClear ? (
        <button type="button" onClick={onClear} className={cn(SHOW_MORE_CLASS, 'mt-1')}>
          <Trans>Șterge filtrele</Trans>
        </button>
      ) : null}
    </div>
  )
}

/** Under the rows: the next rows for a signed-in reader, the sign-in control for everyone else (the first page stays). */
export function StenogrameListFoot({
  gate,
  hasMore,
  isFetching,
  onMore,
  moreLabel,
}: {
  readonly gate: PagingGateState
  readonly hasMore: boolean
  readonly isFetching: boolean
  readonly onMore: () => void
  readonly moreLabel: string
}) {
  if (gate === 'sign-in' || gate === 'renew') return <SignInToSeeMore state={gate} className="pt-4" />
  if (!hasMore) return null
  return (
    <button type="button" disabled={isFetching || gate !== 'open'} onClick={onMore} className={cn(SHOW_MORE_CLASS, 'disabled:opacity-50')}>
      {isFetching ? <Trans>Se încarcă…</Trans> : moreLabel}
    </button>
  )
}
