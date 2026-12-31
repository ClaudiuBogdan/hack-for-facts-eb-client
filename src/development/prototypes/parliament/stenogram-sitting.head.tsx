import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft, ArrowRight, ExternalLink, Printer } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { ChamberMark, type ChamberMarkChamber } from '@/features/parliament/components/chamber-mark'
import { ParliamentStenogramFailureNotice } from '@/features/parliament/components/parliament-stenogram-failure'
import { ParliamentWayBackLine } from '@/features/parliament/components/parliament-way-back-line'
import { useParliamentLocale } from '@/features/parliament/hooks/use-parliament-locale'
import { withParliamentSiteKeys } from '@/features/parliament/lib/parliament-list-address'
import { classifyStenogramFailure } from '@/features/parliament/lib/parliament-stenogram-error'
import {
  formatSittingDate,
  formatSittingDateShort,
  sessionDateProvenanceNote,
  sourceLinkLabel,
  sourcePrecisionNote,
  sourceSystemLabel,
  stenogramAvailabilityDescription,
  stenogramAvailabilityLabel,
} from '@/features/parliament/lib/stenogram-presentation'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentStenogramAvailability, ParliamentStenogramSessionRef } from '@/schemas/parliament'
import { SITTING_TOP_ID, sittingHeading, weekdayOf, type SittingModel } from './stenogram-sitting.model'
import { chairNames } from './stenogram-sitting.panels'

/**
 * The sitting's head in the front-door look (`RuledFrame`, the hubs' way-home line, a large title), its actions, its
 * figures, its foot and its loading and failure states. The way back is the hubs' „Acasă / Parlament / Stenograme"
 * inside the head: the sitting itself is the h1, so the line needs no fourth item and stays on one line at 360.
 */

export function chamberMarkOf(chamber: string | undefined): ChamberMarkChamber | undefined {
  if (chamber === 'camera_deputatilor') return 'camera'
  if (chamber === 'senat') return 'senat'
  if (chamber === 'comun') return 'comun'
  return undefined
}

/** A capture that is not complete says so beside the chamber: a hollow mark and the word, no tinted badge. */
function AvailabilityMark({ availability }: { readonly availability: ParliamentStenogramAvailability }) {
  if (availability === 'COMPLETE') return null
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-foreground">
      <span aria-hidden="true" className="size-2.5 rounded-full border-2 border-foreground/70" />
      {stenogramAvailabilityLabel(availability)}
    </span>
  )
}

function SittingActions({ model }: { readonly model: SittingModel }) {
  const session = model.session
  if (!session) return null
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
      <a
        href={session.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-foreground underline underline-offset-4 hover:text-primary sm:min-h-9"
      >
        {sourceLinkLabel(session.sourceSystem, session.sourceUrlKind)}
        <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
      </a>
      <span className="flex items-center gap-1">
        <CopyButton ariaLabel={t`Copiază linkul acestei ședințe`} onCopy={() => navigator.clipboard.writeText(window.location.href)} />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={model.filterActive ? t`Printează extrasul filtrat` : t`Printează stenograma`}
          className="h-9 w-9 p-2 text-muted-foreground"
          onClick={() => window.print()}
        >
          <Printer aria-hidden="true" className="size-4" />
        </Button>
      </span>
    </div>
  )
}

/** „16.01 – 17.17 · condusă de … · o pauză consemnată": what the sitting was, in one line. */
function SittingLine({ model }: { readonly model: SittingModel }) {
  const locale = useParliamentLocale()
  const session = model.session
  if (!session) return null
  const start = session.startTimeText
  const end = session.endTimeText
  const chairs = chairNames(model, locale)
  const pauses = model.moments.filter((moment) => moment.kind === 'pause').length
  const parts = [
    start && end ? t`de la ${start} la ${end}` : start ? t`de la ${start}` : end ? t`până la ${end}` : null,
    chairs ? t`condusă de ${chairs}` : session.presidingText ? t`condusă de ${session.presidingText}` : null,
    pauses > 0 ? plural(pauses, { one: 'o pauză', few: '# pauze', other: '# de pauze' }) : null,
  ].filter((part): part is string => part !== null)
  if (parts.length === 0) return null
  return <>{parts.join(' · ')}</>
}

export function SittingHead({
  model,
  size,
  aside,
  after,
  children,
}: {
  readonly model: SittingModel
  readonly size: 'large' | 'compact'
  readonly aside?: ReactNode
  /** Under the actions, in the left column. */
  readonly after?: ReactNode
  readonly children?: ReactNode
}) {
  const locale = useParliamentLocale()
  const session = model.session
  if (!session) return null
  const day = session.sessionDate ? formatSittingDate(session.sessionDate, locale) : undefined
  const mark = chamberMarkOf(session.chamber)
  const weekday = weekdayOf(session.sessionDate, locale)
  return (
    <section className="border-b">
      <RuledFrame className={size === 'large' ? 'py-7 sm:py-10' : 'py-6 sm:py-8'}>
        <div className="print:hidden">
          <ParliamentWayBackLine section="stenograme" />
        </div>
        <div className={cn('mt-5 grid grid-cols-1 items-start gap-6 lg:gap-10', aside ? 'lg:grid-cols-12' : null)}>
          <div className={cn('min-w-0', aside ? 'lg:col-span-7' : null)}>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {mark ? <ChamberMark chamber={mark} className="text-sm text-muted-foreground" /> : null}
              {weekday ? <span className="first-letter:uppercase">{weekday}</span> : null}
              <AvailabilityMark availability={session.availability} />
            </p>
            <h1
              id={SITTING_TOP_ID}
              tabIndex={-1}
              className={cn(
                'mt-2 scroll-mt-24 text-balance text-foreground focus:outline-none',
                size === 'large'
                  ? 'max-w-[22ch] text-[clamp(1.75rem,5.5vw+0.6rem,2.25rem)] font-extrabold leading-[1.04] tracking-[-0.035em] sm:text-5xl'
                  : 'max-w-[34ch] text-2xl font-bold leading-tight tracking-tight sm:text-3xl',
              )}
            >
              {sittingHeading(session.chamber, day)}
            </h1>
            <p className={cn('mt-3 max-w-[60ch] text-muted-foreground', size === 'large' ? 'text-base sm:text-lg' : 'text-sm sm:text-base')}>
              <SittingLine model={model} />
            </p>
            {children}
            <div className="mt-4">
              <SittingActions model={model} />
            </div>
            {after}
          </div>
          {aside ? <div className="min-w-0 lg:col-span-5">{aside}</div> : null}
        </div>
      </RuledFrame>
    </section>
  )
}

/** Three figures, each from the reads: the turns and the speakers of the transcript, the votes of the same day. */
export function SittingFigures({ model }: { readonly model: SittingModel }) {
  const figures: { key: string; value: number; label: string }[] = [
    { key: 'turns', value: model.totalContributions, label: plural(model.totalContributions, { one: 'luare de cuvânt', other: 'luări de cuvânt' }) },
    { key: 'speakers', value: model.speakers.length, label: plural(model.speakers.length, { one: 'vorbitor', other: 'vorbitori' }) },
  ]
  // No zero: the votes register does not cover every year, so an empty day is not a day without votes.
  if (model.votesRead.enabled && model.votesRead.total !== undefined && model.votesRead.total > 0) {
    figures.push({ key: 'votes', value: model.votesRead.total, label: plural(model.votesRead.total, { one: 'vot în plen în aceeași zi', other: 'voturi în plen în aceeași zi' }) })
  }
  return (
    <dl className={cn('mt-5 grid max-w-xl border-y', figures.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
      {figures.map((figure, index) => (
        <div key={figure.key} className={cn('flex flex-col px-3 py-3 first:pl-0 sm:px-4', index > 0 && 'border-l')}>
          <dt className="order-2 mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">{figure.label}</dt>
          <dd className="order-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground sm:text-3xl">{figure.value}</dd>
        </div>
      ))}
    </dl>
  )
}

// ── the foot ─────────────────────────────────────────────────────────────────

function SittingStep({ direction, sitting }: { readonly direction: 'previous' | 'next'; readonly sitting: ParliamentStenogramSessionRef }) {
  const locale = useParliamentLocale()
  const date = formatSittingDateShort(sitting.sessionDate, locale)
  return (
    <Link
      to="."
      search={((previous: Record<string, unknown>) => ({ ...previous, sesiune: sitting.sessionKey, vorbitori: undefined, interventie: undefined })) as never}
      className={cn('group flex min-h-11 flex-col justify-center gap-0.5 text-sm', direction === 'next' && 'items-end text-right')}
    >
      <span className="text-xs text-muted-foreground">{direction === 'previous' ? t`Ședința anterioară` : t`Ședința următoare`}</span>
      <span className="inline-flex items-center gap-1.5 font-medium text-foreground group-hover:underline group-hover:underline-offset-4">
        {direction === 'previous' ? <ArrowLeft aria-hidden="true" className="size-3.5" /> : null}
        {date}
        {direction === 'next' ? <ArrowRight aria-hidden="true" className="size-3.5" /> : null}
      </span>
    </Link>
  )
}

/** Neighbouring sittings (served), then the provenance: where a citation belongs, and printed on paper too. */
export function SittingFoot({ model }: { readonly model: SittingModel }) {
  const locale = useParliamentLocale()
  const session = model.session
  const navigation = model.transcript.data?.navigation
  if (!session) return null
  const precision = sourcePrecisionNote(session.sourceUrlKind)
  const dateNote = sessionDateProvenanceNote(session.sessionDateSource)
  return (
    <section className="border-b">
      <RuledFrame className="py-8">
        {navigation?.previous || navigation?.next ? (
          <nav aria-label={t`Navigare între ședințe`} className="flex items-start justify-between gap-4 border-b pb-6 print:hidden">
            {navigation.previous ? <SittingStep direction="previous" sitting={navigation.previous} /> : <span />}
            {navigation.next ? <SittingStep direction="next" sitting={navigation.next} /> : null}
          </nav>
        ) : null}
        <div className="mt-6 max-w-[70ch] space-y-1.5 text-sm leading-relaxed text-muted-foreground">
          <p>
            <span className="font-medium text-foreground">{t`Sursa:`}</span> {sourceSystemLabel(session.sourceSystem)}. {dateNote}
          </p>
          {precision ? <p>{precision}</p> : null}
          <p>{stenogramAvailabilityDescription(session.availability, session.chamber)}</p>
          {session.title ? <p>{t`Titlul tipărit la sursă: „${session.title}".`}</p> : null}
          {session.sourceUpdatedAt ? <p>{t`Captura sursei, actualizată la ${formatSittingDateShort(session.sourceUpdatedAt.slice(0, 10), locale)}.`}</p> : null}
          <p className="hidden break-all print:block">{session.sourceUrl}</p>
        </div>
      </RuledFrame>
    </section>
  )
}

// ── states ───────────────────────────────────────────────────────────────────

export function SittingPending() {
  return (
    <section className="border-b" aria-busy="true" aria-label={t`Se încarcă stenograma ședinței`}>
      <RuledFrame className="py-8 sm:py-10">
        <ParliamentWayBackLine section="stenograme" />
        <div className="mt-6 h-10 w-2/3 animate-pulse rounded-sm bg-muted/60" />
        <div className="mt-4 h-5 w-1/2 animate-pulse rounded-sm bg-muted/60" />
        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <HubPending rows={8} />
          <HubPending rows={6} className="hidden lg:block" />
        </div>
      </RuledFrame>
    </section>
  )
}

/**
 * A sitting that cannot be read: the reader's own failure notice, told apart (not found, held but unreadable, a failed
 * read). A held sitting keeps its identity above it. No second „Toate stenogramele" link: the way-back line has it.
 */
export function SittingFailure({ model }: { readonly model: SittingModel }) {
  const locale = useParliamentLocale()
  const failure = classifyStenogramFailure(model.transcript.error)
  const held = failure.session
  const mark = chamberMarkOf(held?.chamber)
  return (
    <section className="flex flex-1 flex-col">
      <RuledFrame className="flex-1 py-8 sm:py-10">
        <ParliamentWayBackLine section="stenograme" />
        {held ? (
          <div className="mt-5">
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              {mark ? <ChamberMark chamber={mark} className="text-sm text-muted-foreground" /> : null}
              <AvailabilityMark availability={held.availability} />
            </p>
            <h1 className="mt-2 max-w-[24ch] text-balance text-3xl font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-4xl">
              {sittingHeading(held.chamber, held.sessionDate ? formatSittingDate(held.sessionDate, locale) : undefined)}
            </h1>
          </div>
        ) : null}
        <ParliamentStenogramFailureNotice
          className="mt-6 max-w-3xl"
          failure={failure}
          asPageTitle={!held}
          onRetry={failure.retryable ? () => void model.transcript.refetch() : undefined}
          {...(held && { sourceUrl: held.sourceUrl, sourceLabel: sourceLinkLabel(undefined, held.sourceUrlKind, held.sourceUrl) })}
        >
          <Link to="/parlament/stenograme" search={withParliamentSiteKeys({}) as never} className="inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 sm:min-h-9">
            <Trans>Vezi toate ședințele</Trans>
          </Link>
        </ParliamentStenogramFailureNotice>
      </RuledFrame>
    </section>
  )
}
