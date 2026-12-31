import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowLeft, ArrowRight, ExternalLink, Printer } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/copy-button'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentStenogramAvailability, ParliamentStenogramSessionRef } from '@/schemas/parliament'
import type { StenogramSittingModel } from '../hooks/use-stenogram-sitting'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import type { ParliamentStenogramFailure } from '../lib/parliament-stenogram-error'
import { formatSittingHeadingDay, sittingHeadingMessage } from '../lib/stenogram-sitting-heading'
import { listOf, weekdayOf, type SittingMomentKind } from '../lib/stenogram-sitting-model'
import {
  formatSittingDateShort,
  sessionDateProvenanceNote,
  sourceLinkLabel,
  sourcePrecisionNote,
  sourceSystemLabel,
  stenogramAvailabilityDescription,
  stenogramAvailabilityLabel,
} from '../lib/stenogram-presentation'
import { ChamberMark, type ChamberMarkChamber } from './chamber-mark'
import { ParliamentStenogramFailureNotice } from './parliament-stenogram-failure'
import { ParliamentWayBackLine } from './parliament-way-back-line'

/**
 * The sitting page's frame and head in the front-door look (owner, 10 Dec 2026, variant A): the white surface,
 * `RuledFrame`, the hubs' way-home line „Acasă / Parlament / Stenograme" inside the head (the sitting is the h1, so
 * the line needs no fourth item), the chamber and the weekday, the h1, the times, chairs and pauses, the figures, the
 * actions and the course of the sitting. Every state (loading, failed, not found, source only) stands in the same
 * frame, so the page does not jump between them.
 */

/** The page's own heading: where „back to top" returns focus. */
export const SITTING_TOP_ID = 'stenogram-sitting-top'

/** The page's surface: it fills the screen at least, so a short state never leaves the footer mid-screen. */
export function StenogramSittingFrame({ children }: { readonly children: ReactNode }) {
  return <div className="relative flex min-h-dvh w-full min-w-0 flex-col overflow-x-clip bg-background [font-feature-settings:'ss03']">{children}</div>
}

function chamberMarkOf(chamber: string | undefined): ChamberMarkChamber | undefined {
  if (chamber === 'camera_deputatilor') return 'camera'
  if (chamber === 'senat') return 'senat'
  if (chamber === 'comun') return 'comun'
  return undefined
}

/** The sitting's name, from its served date and chamber: the same message the page's head (`<title>`) prints. */
function useSittingHeading(chamber: string | undefined, date: string | undefined): string {
  const { i18n } = useLingui()
  return i18n._(sittingHeadingMessage(chamber, formatSittingHeadingDay(date, i18n.locale)))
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

/** The chamber, the weekday and the capture's state, over the h1. */
function SittingKicker({ chamber, date, availability }: { readonly chamber: string | undefined; readonly date: string | undefined; readonly availability: ParliamentStenogramAvailability }) {
  const locale = useParliamentLocale()
  const mark = chamberMarkOf(chamber)
  const weekday = weekdayOf(date, locale)
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground print:hidden">
      {mark ? <ChamberMark chamber={mark} className="text-sm text-muted-foreground" /> : null}
      {weekday ? <span className="first-letter:uppercase">{weekday}</span> : null}
      <AvailabilityMark availability={availability} />
    </p>
  )
}

function SittingActions({ model }: { readonly model: StenogramSittingModel }) {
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
        {/* Print prints what is on screen, and its name says which: a filtered reading prints as the excerpt it is. */}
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

/** „de la 16.01 la 17.17 · condusă de … · o pauză": what the sitting was, in one line. Chairs only when named. */
function SittingLine({ model }: { readonly model: StenogramSittingModel }) {
  const session = model.session
  if (!session) return null
  const start = session.startTimeText
  const end = session.endTimeText
  const chairs = model.chairs.length > 0 ? listOf(model.chairs.map((speaker) => speaker.name)) : undefined
  const pauses = model.moments.filter((moment) => moment.kind === 'pause').length
  const parts = [
    start && end ? t`de la ${start} la ${end}` : start ? t`de la ${start}` : end ? t`până la ${end}` : null,
    chairs ? t`condusă de ${chairs}` : null,
    pauses > 0 ? plural(pauses, { one: 'o pauză', few: '# pauze', other: '# de pauze' }) : null,
  ].filter((part): part is string => part !== null)
  if (parts.length === 0) return null
  return <p className="mt-3 max-w-[60ch] text-base text-muted-foreground sm:text-lg print:text-sm print:text-black">{parts.join(' · ')}</p>
}

/**
 * The figures: the turns and the speakers of the transcript (in the server's HTML), and the votes of the same day,
 * read in the browser. The votes cell keeps its room while it is read; it is left out when the register has none,
 * never shown as 0 (the register does not cover every year).
 */
function SittingFigures({ model }: { readonly model: StenogramSittingModel }) {
  const votes = model.day.votes
  const figures: { key: string; value: ReactNode; label: ReactNode }[] = [
    { key: 'turns', value: model.totalContributions, label: plural(model.totalContributions, { one: 'luare de cuvânt', other: 'luări de cuvânt' }) },
    { key: 'speakers', value: model.speakers.length, label: plural(model.speakers.length, { one: 'vorbitor', other: 'vorbitori' }) },
  ]
  if (votes.enabled && votes.isPending) {
    figures.push({
      key: 'votes',
      value: <span aria-hidden="true" className="inline-block h-7 w-10 animate-pulse rounded-sm bg-muted/60 align-middle sm:h-8" />,
      label: <span className="sr-only">{t`Se încarcă voturile zilei`}</span>,
    })
  } else if (votes.figure !== undefined) {
    figures.push({ key: 'votes', value: votes.figure, label: plural(votes.figure, { one: 'vot în plen în aceeași zi', other: 'voturi în plen în aceeași zi' }) })
  }
  return (
    <dl className="mt-5 grid max-w-xl grid-cols-3 border-y print:hidden" data-sitting-figures>
      {figures.map((figure, index) => (
        <div key={figure.key} className={cn('flex flex-col px-3 py-3 first:pl-0 sm:px-4', index > 0 && 'border-l')}>
          <dt className="order-2 mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">{figure.label}</dt>
          <dd className="order-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground sm:text-3xl">{figure.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function momentWord(kind: SittingMomentKind): string {
  switch (kind) {
    case 'start':
      return t`începutul ședinței`
    case 'pause':
      return t`pauză`
    case 'chair':
      return t`schimbare la conducere`
    case 'end':
      return t`sfârșitul ședinței`
  }
}

/** The course of the sitting in one row: the printed times where there are any, each a jump to its note. */
function MomentsStrip({ model }: { readonly model: StenogramSittingModel }) {
  if (model.moments.length === 0) return null
  return (
    <div className="mt-6 print:hidden">
      <h2 className="text-xs font-medium text-muted-foreground">{t`Desfășurarea, din notele stenogramei`}</h2>
      <ol className="mt-1.5 flex flex-wrap items-stretch gap-x-1 gap-y-1">
        {model.moments.map((moment, index) => (
          <li key={moment.position} className="flex items-center gap-1">
            {index > 0 ? <span aria-hidden="true" className="h-px w-4 bg-border" /> : null}
            <button
              type="button"
              onClick={() => model.jumpTo(moment.position)}
              className="inline-flex min-h-9 items-baseline gap-1.5 rounded-sm border px-2.5 py-1 text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {moment.time ? <span className="font-semibold tabular-nums text-foreground">{moment.time}</span> : null}{' '}
              <span className="text-muted-foreground">{momentWord(moment.kind)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

const H1_CLASS = 'mt-2 max-w-[22ch] scroll-mt-24 text-balance text-[clamp(1.75rem,5.5vw+0.6rem,2.25rem)] font-extrabold leading-[1.04] tracking-[-0.035em] text-foreground focus:outline-none sm:text-5xl print:max-w-none print:text-2xl print:text-black'

export function StenogramSittingHead({ model, aside }: { readonly model: StenogramSittingModel; readonly aside: ReactNode }) {
  const session = model.session
  const heading = useSittingHeading(session?.chamber, session?.sessionDate)
  if (!session) return null
  return (
    <section className="border-b print:border-b-0">
      <RuledFrame className="py-7 sm:py-10 print:py-2">
        <div className="print:hidden">
          <ParliamentWayBackLine section="stenograme" />
        </div>
        <div className="mt-5 grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-10 print:mt-0 print:block">
          <div className="min-w-0 lg:col-span-7">
            <SittingKicker chamber={session.chamber} date={session.sessionDate} availability={session.availability} />
            <h1 id={SITTING_TOP_ID} tabIndex={-1} className={H1_CLASS}>
              {heading}
            </h1>
            <SittingLine model={model} />
            <SittingFigures model={model} />
            <div className="mt-4">
              <SittingActions model={model} />
            </div>
            <MomentsStrip model={model} />
          </div>
          <div className="min-w-0 lg:col-span-5">{aside}</div>
        </div>
      </RuledFrame>
    </section>
  )
}

/** One neighbouring sitting (served by the API, not derived), labelled with its date. */
function SittingStep({ direction, sitting }: { readonly direction: 'previous' | 'next'; readonly sitting: ParliamentStenogramSessionRef }) {
  const locale = useParliamentLocale()
  const date = formatSittingDateShort(sitting.sessionDate, locale)
  return (
    <Link
      to="/parlament/stenograme/sedinte/$sessionKey"
      params={{ sessionKey: sitting.sessionKey }}
      search={withParliamentSiteKeys({}) as never}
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

/** Neighbouring sittings, then the provenance: where a citation belongs, and printed on paper too. */
export function StenogramSittingFoot({ model }: { readonly model: StenogramSittingModel }) {
  const locale = useParliamentLocale()
  const session = model.session
  const navigation = model.transcript.data?.navigation
  if (!session) return null
  const precision = sourcePrecisionNote(session.sourceUrlKind)
  const dateNote = sessionDateProvenanceNote(session.sessionDateSource)
  return (
    <section className="border-b print:border-b-0">
      <RuledFrame className="py-8 print:py-2">
        {navigation?.previous || navigation?.next ? (
          <nav aria-label={t`Navigare între ședințe`} className="flex items-start justify-between gap-4 border-b pb-6 print:hidden">
            {navigation.previous ? <SittingStep direction="previous" sitting={navigation.previous} /> : <span />}
            {navigation.next ? <SittingStep direction="next" sitting={navigation.next} /> : null}
          </nav>
        ) : null}
        <div className="mt-6 max-w-[70ch] space-y-1.5 text-sm leading-relaxed text-muted-foreground print:mt-0 print:text-black" data-sitting-provenance>
          <p>
            <Trans>Sursă: {sourceSystemLabel(session.sourceSystem)}.</Trans> {dateNote}
          </p>
          {precision ? <p>{precision}</p> : null}
          {/* „The full text" is the whole sitting's, never an excerpt's. */}
          {model.filterActive && session.availability === 'COMPLETE' ? null : <p>{stenogramAvailabilityDescription(session.availability, session.chamber)}</p>}
          {session.title ? <p>{t`Titlul tipărit la sursă: „${session.title}".`}</p> : null}
          {session.sourceUpdatedAt ? <p>{t`Captura sursei, actualizată la ${formatSittingDateShort(session.sourceUpdatedAt.slice(0, 10), locale)}.`}</p> : null}
          <p className="hidden break-all print:block">{session.sourceUrl}</p>
        </div>
      </RuledFrame>
    </section>
  )
}

// ── states ───────────────────────────────────────────────────────────────────

/** Loading: the line, and the head's and the text's shapes. No h1 until the sitting is known. */
export function StenogramSittingPending() {
  return (
    <section className="flex flex-1 flex-col" aria-busy="true" aria-label={t`Se încarcă stenograma ședinței`}>
      <RuledFrame className="flex-1 py-7 sm:py-10">
        <ParliamentWayBackLine section="stenograme" />
        <div className="mt-6 h-4 w-40 animate-pulse rounded-sm bg-muted/60" />
        <div className="mt-3 h-10 w-2/3 animate-pulse rounded-sm bg-muted/60 sm:h-12" />
        <div className="mt-4 h-5 w-1/2 animate-pulse rounded-sm bg-muted/60" />
        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <HubPending rows={8} />
          <HubPending rows={6} className="hidden lg:block" />
        </div>
      </RuledFrame>
    </section>
  )
}

/**
 * A sitting that cannot be read: the reader's failure notice, told apart (not found, held but unreadable, a failed
 * read). A held sitting keeps its name above it, and that name is the one h1; otherwise the notice's title is. No
 * second „Toate stenogramele" link: the way-back line has it.
 */
export function StenogramSittingFailure({ failure, onRetry }: { readonly failure: ParliamentStenogramFailure; readonly onRetry?: () => void }) {
  const held = failure.session
  const heading = useSittingHeading(held?.chamber, held?.sessionDate)
  return (
    <section className="flex flex-1 flex-col">
      <RuledFrame className="flex-1 py-7 sm:py-10">
        <ParliamentWayBackLine section="stenograme" />
        {held ? (
          <div className="mt-5">
            <SittingKicker chamber={held.chamber} date={held.sessionDate} availability={held.availability} />
            <h1 className={H1_CLASS}>{heading}</h1>
          </div>
        ) : null}
        <ParliamentStenogramFailureNotice
          className="mt-6 max-w-3xl"
          failure={failure}
          asPageTitle={!held}
          onRetry={failure.retryable ? onRetry : undefined}
          {...(held && { sourceUrl: held.sourceUrl, sourceLabel: sourceLinkLabel(undefined, held.sourceUrlKind, held.sourceUrl) })}
        >
          <Link
            to="/parlament/stenograme"
            search={withParliamentSiteKeys({}) as never}
            className="inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 sm:min-h-9"
          >
            <Trans>Vezi toate ședințele</Trans>
          </Link>
        </ParliamentStenogramFailureNotice>
      </RuledFrame>
    </section>
  )
}
