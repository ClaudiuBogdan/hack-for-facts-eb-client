import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import type { PagingGateState } from '@/components/auth/use-paging-gate'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { sessionTimeSpan, sourceLinkLabel, sourcePrecisionNote, stenogramAvailabilityLabel, stenogramChamberLabel, stenogramChamberShortLabel, yieldsReading } from '@/features/parliament/lib/stenogram-presentation'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentSpeech, ParliamentStenogramSession } from '@/schemas/parliament'
import { longDay, monthTitle, weekdayAndDay, weekdayShortAndDay } from './tab-stenograme.model'

/**
 * The tab's rows in the front-door language: a sitting as one line (or one cell of the day's row), a speech as a
 * speaker and three lines of its text. A row's parts that open different things are siblings, never a link in a link:
 * the reading (our page), the official source (leaves the site), the speaker's page.
 */

export const LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
const MAIN_CLASS = 'group flex min-h-11 min-w-0 flex-1 px-1 transition-colors'
const NEW_TAB = ' (se deschide într-o filă nouă)'

// ─────────────────────────────────────────────────────────── marks ──

const CHAMBER_SHAPE: Readonly<Record<string, string>> = {
  // The house pair of the stenogram and vote pages: a green square, a red disc. A joint sitting takes neither.
  camera_deputatilor: 'bg-parliament-commons',
  senat: 'rounded-full bg-parliament-senate',
  comun: 'rotate-45 bg-foreground/60',
}

/**
 * Which assembly sat: a small shape and the name in plain words (the shape differs too, not the colour alone).
 * `shortOnPhone` prints the app's short name below `sm` („Camera", „Senat", „Comună"), where a row is two lines.
 */
export function ChamberMark({ chamber, shortOnPhone = false, className }: { readonly chamber: string | undefined; readonly shortOnPhone?: boolean; readonly className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2 text-sm text-foreground/80', className)}>
      <span aria-hidden="true" className={cn('size-2.5 shrink-0', CHAMBER_SHAPE[chamber ?? ''] ?? 'rounded-full border border-muted-foreground')} />
      {shortOnPhone ? (
        <>
          <span className="truncate sm:hidden">{stenogramChamberShortLabel(chamber)}</span>
          <span className="hidden truncate sm:inline">{stenogramChamberLabel(chamber)}</span>
        </>
      ) : (
        <span className="truncate">{stenogramChamberLabel(chamber)}</span>
      )}
    </span>
  )
}

/** How much of a sitting can be read here, said only when it is not all of it: a shape and a plain name. */
function AvailabilityMark({ availability }: { readonly availability: ParliamentStenogramSession['availability'] }) {
  if (availability === 'COMPLETE') return null
  return (
    <span className="inline-flex items-center gap-1.5 text-foreground/80">
      <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', availability === 'PARTIAL' ? 'bg-status-partial-fg' : 'border border-muted-foreground')} />
      {stenogramAvailabilityLabel(availability)}
    </span>
  )
}

/** A sitting's counts, and its availability when the text is partial or absent. No zero is printed for a sitting with no text. */
function SittingFacts({ session, className }: { readonly session: ParliamentStenogramSession; readonly className?: string }) {
  const counted = session.speechCount > 0
  return (
    <span className={cn('inline-flex min-w-0 flex-wrap items-center gap-x-2 tabular-nums', className)}>
      {counted ? (
        <span>
          {session.speechCount} {countedNoun(session.speechCount, 'intervenție', 'intervenții')} · {session.speakerCount} {countedNoun(session.speakerCount, 'vorbitor', 'vorbitori')}
        </span>
      ) : null}
      <AvailabilityMark availability={session.availability} />
    </span>
  )
}

const sourceHost = (sourceSystem: string | undefined) => (sourceSystem === 'senat_stenogram' ? 'senat.ro' : 'cdep.ro')

/** The official source, leaving the site: the host's name from `sm`, an icon on a phone; always a 44 px target. */
function SourceLink({ href, label, note, host, className }: { readonly href: string; readonly label: string; readonly note?: string; readonly host?: string; readonly className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={note ?? label}
      className={cn('flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 px-1 text-xs text-muted-foreground transition-colors hover:text-foreground', className)}
    >
      {host ? <span className="hidden sm:inline">{host}</span> : null}
      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">
        {label}
        {NEW_TAB}
      </span>
    </a>
  )
}

function SittingSource({ session, withHost = true }: { readonly session: ParliamentStenogramSession; readonly withHost?: boolean }) {
  return (
    <SourceLink
      href={session.sourceUrl}
      label={sourceLinkLabel(session.sourceSystem, session.sourceUrlKind)}
      note={sourcePrecisionNote(session.sourceUrlKind)}
      host={withHost ? sourceHost(session.sourceSystem) : undefined}
      className={withHost ? 'sm:w-24 sm:justify-end' : undefined}
    />
  )
}

/** The reading of a sitting, or plain text where no reading is served (the source link beside it is then the way on). */
function SittingMain({ session, className, children }: { readonly session: ParliamentStenogramSession; readonly className?: string; readonly children: ReactNode }) {
  if (!yieldsReading(session.availability)) return <div className={cn(MAIN_CLASS, className)}>{children}</div>
  return (
    <Link to="/parlament/stenograme/sedinte/$sessionKey" params={{ sessionKey: session.sessionKey }} className={cn(MAIN_CLASS, 'hover:bg-muted/40', className)}>
      {children}
    </Link>
  )
}

// ──────────────────────────────────────────────────── months, days ──

type Group<T> = { readonly key: string; readonly items: readonly T[] }

/** Consecutive rows with one key, in the order served (latest first): nothing is re-sorted. */
function runs<T>(rows: readonly T[], keyOf: (row: T) => string): Group<T>[] {
  const groups: { key: string; items: T[] }[] = []
  for (const row of rows) {
    const key = keyOf(row)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(row)
    else groups.push({ key, items: [row] })
  }
  return groups
}

const NO_DATE = 'fara-data'

function MonthHeading({ month, first }: { readonly month: string; readonly first: boolean }) {
  return <h2 className={cn(HUB_CAPTION_CLASS, 'pb-2', first ? 'pt-2' : 'pt-6')}>{month === NO_DATE ? 'Fără dată publicată în sursă' : monthTitle(month)}</h2>
}

// ─────────────────────────────────────────── sittings, one per line ──

function SittingLine({ session }: { readonly session: ParliamentStenogramSession }) {
  const span = sessionTimeSpan(session)
  return (
    <li className="flex items-stretch" data-steno-row>
      {/* A phone's row is two lines: the day, the assembly and the hours, then the counts. From `sm` it is one. */}
      <SittingMain session={session} className="flex-col justify-center gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-start sm:gap-4">
        <span className="flex min-w-0 items-center gap-x-3 sm:contents">
          <span className="shrink-0 text-sm font-medium tabular-nums text-foreground underline-offset-4 group-hover:underline sm:w-36">
            {session.sessionDate ? (
              <>
                <span className="sm:hidden">{weekdayShortAndDay(session.sessionDate)}</span>
                <span className="hidden sm:inline">{weekdayAndDay(session.sessionDate)}</span>
              </>
            ) : (
              'Fără dată'
            )}
          </span>
          <ChamberMark chamber={session.chamber} shortOnPhone className="shrink-0 sm:w-48" />
          {span ? <span className="shrink-0 text-sm tabular-nums text-foreground/80 sm:w-28">{span}</span> : <span className="hidden sm:block sm:w-28 sm:shrink-0" />}
        </span>
        <SittingFacts session={session} className="text-xs text-muted-foreground sm:flex-1 sm:text-sm" />
      </SittingMain>
      <SittingSource session={session} />
    </li>
  )
}

/**
 * Sittings as lines under their month: the day, the assembly, the hours, the counts, the source. The month's name
 * is said once, in the heading (left out where the reader has chosen one month or one day).
 */
export function SittingLines({ sessions, monthHeadings = true }: { readonly sessions: readonly ParliamentStenogramSession[]; readonly monthHeadings?: boolean }) {
  const months = runs(sessions, (session) => session.sessionDate?.slice(0, 7) ?? NO_DATE)
  return (
    <div>
      {months.map((month, index) => (
        <section key={`${month.key}-${String(index)}`}>
          {monthHeadings || month.key === NO_DATE ? <MonthHeading month={month.key} first={index === 0} /> : null}
          <ol className={LIST_CLASS}>
            {month.items.map((session) => (
              <SittingLine key={session.sessionKey} session={session} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

// ─────────────────────────────────── sittings, a day per row (journal) ──

const COLUMNS = ['camera_deputatilor', 'senat', 'comun'] as const
type Column = (typeof COLUMNS)[number]
const columnOf = (chamber: string): Column => COLUMNS.find((column) => column === chamber) ?? 'comun'

function JournalEntry({ session, named }: { readonly session: ParliamentStenogramSession; readonly named: boolean }) {
  const span = sessionTimeSpan(session)
  // A chamber the three columns do not name keeps its own label in every width.
  const known = COLUMNS.some((column) => column === session.chamber)
  return (
    <div className="flex items-stretch" data-steno-row>
      <SittingMain session={session} className="flex-col justify-center py-1.5">
        <span className="flex min-w-0 items-center gap-x-3">
          {/* From `lg` the column's head shows the name; the cell keeps it for a screen reader. */}
          <ChamberMark chamber={session.chamber} className={known && !named ? 'lg:sr-only' : known ? 'sr-only' : undefined} />
          <span className="text-sm font-medium tabular-nums text-foreground underline-offset-4 group-hover:underline">{span ?? (yieldsReading(session.availability) ? 'Citește stenograma' : 'Fără oră publicată')}</span>
        </span>
        <SittingFacts session={session} className="text-xs text-muted-foreground" />
      </SittingMain>
      <SittingSource session={session} withHost={false} />
    </div>
  )
}

/**
 * Sittings as a journal: one row per day, one column per assembly from `lg` (the column's head names it, so a cell
 * holds only the hours and the counts); on a phone the day, then its sittings with the assembly's name. With one
 * chamber chosen, only its column is drawn. A cell with no sitting is left blank: it claims nothing.
 */
export function SittingJournal({ sessions, chamber, monthHeadings = true }: { readonly sessions: readonly ParliamentStenogramSession[]; readonly chamber?: Column; readonly monthHeadings?: boolean }) {
  const columns: readonly Column[] = chamber ? [chamber] : COLUMNS
  const months = runs(sessions, (session) => session.sessionDate?.slice(0, 7) ?? NO_DATE)
  return (
    <div>
      {chamber ? null : (
        <div aria-hidden="true" className="hidden grid-cols-4 gap-x-4 pt-4 lg:grid">
          <span className="px-1 text-xs text-muted-foreground">Ziua</span>
          {columns.map((column) => (
            <ChamberMark key={column} chamber={column} className="px-1" />
          ))}
        </div>
      )}
      {months.map((month, index) => (
        <section key={`${month.key}-${String(index)}`}>
          {monthHeadings || month.key === NO_DATE ? <MonthHeading month={month.key} first={index === 0} /> : null}
          <ol className={LIST_CLASS}>
            {runs(month.items, (session) => session.sessionDate ?? NO_DATE).map((day, dayIndex) => (
              <li key={`${day.key}-${String(dayIndex)}`} className="grid grid-cols-1 gap-x-4 py-1.5 lg:grid-cols-4 lg:py-0">
                <p className="px-1 pt-1.5 text-sm font-medium text-foreground lg:py-3">{day.key === NO_DATE ? 'Fără dată' : weekdayAndDay(day.key)}</p>
                {columns.map((column) => {
                  const entries = day.items.filter((session) => columnOf(session.chamber) === column)
                  return (
                    <div key={column} className={cn('min-w-0', chamber && 'lg:col-span-3', entries.length === 0 && 'hidden lg:block')}>
                      {entries.map((session) => (
                        <JournalEntry key={session.sessionKey} session={session} named={Boolean(chamber)} />
                      ))}
                    </div>
                  )
                })}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

// ───────────────────────────────────────────────────────── speeches ──

/** „Domnul X:" with nothing after the colon is no text (the card's rule today). */
function isSpeakerLineOnly(text: string): boolean {
  return text.trim().replace(/^(domnul|doamna|dl\.?|dna\.?)\b[^:]*:\s*/i, '').trim().length === 0
}

/** The row's text: the summary, else the first line of the transcript that says something, else the title (today's order). */
function leadText(speech: ParliamentSpeech): string | null {
  const summary = speech.summary?.trim()
  if (summary && !isSpeakerLineOnly(summary)) return summary.replace(/\s+/g, ' ')
  const line = speech.fullText?.split('\n').find((raw) => raw.trim() && !isSpeakerLineOnly(raw))
  if (line) return line.trim()
  const title = speech.title?.trim()
  return title ? title : null
}

function SpeechRow({ speech }: { readonly speech: ParliamentSpeech }) {
  const lead = leadText(speech)
  const name = speech.speaker?.fullName ?? speech.speakerName
  const text = <span className="line-clamp-3 text-sm leading-relaxed text-foreground/90">{lead ?? 'Text indisponibil în rezumat'}</span>
  const mainClass = cn(MAIN_CLASS, 'col-span-2 pb-3 hover:bg-muted/40 sm:py-2.5')
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] sm:flex sm:items-stretch sm:gap-4" data-steno-row>
      <div className="flex min-h-11 min-w-0 items-center gap-x-2 px-1 sm:w-56 sm:shrink-0 sm:flex-col sm:items-start sm:justify-center sm:gap-0 sm:py-2">
        {speech.speaker ? (
          <Link
            to="/parlament/membri/$memberId/interventii"
            params={{ memberId: speech.speaker.mandateKey }}
            className="inline-flex min-h-11 min-w-0 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0"
          >
            <span className="truncate">{name}</span>
          </Link>
        ) : (
          <span className="truncate text-sm font-medium text-foreground">{name ?? 'Vorbitor nepublicat'}</span>
        )}
        {speech.speaker?.groupName ? <span className="shrink-0 truncate text-xs text-muted-foreground">{speech.speaker.groupName}</span> : null}
      </div>
      {speech.sourceUrl ? (
        <SourceLink href={speech.sourceUrl} label={sourceLinkLabel(undefined, speech.sourceUrlKind, speech.sourceUrl)} note={sourcePrecisionNote(speech.sourceUrlKind)} className="sm:order-last" />
      ) : (
        <span className="sm:order-last sm:w-11" />
      )}
      {/* A turn with a proven place in its sitting opens there, in the full text; an older one opens its own page. */}
      {speech.isCanonical && speech.sessionKey ? (
        <Link to="/parlament/stenograme/sedinte/$sessionKey" params={{ sessionKey: speech.sessionKey }} search={{ interventie: speech.speechKey }} className={mainClass}>
          {text}
        </Link>
      ) : (
        <Link to="/parlament/stenograme/$speechKey" params={{ speechKey: speech.speechKey }} className={mainClass}>
          {text}
        </Link>
      )}
    </li>
  )
}

/**
 * Speeches under their sitting: the day and the assembly are said once, in the group's head, with the way into the
 * whole sitting; each row is then a speaker and the start of what was said. The order is the one served.
 */
export function SpeechGroups({ speeches }: { readonly speeches: readonly ParliamentSpeech[] }) {
  const groups = runs(speeches, (speech) => speech.sessionKey ?? `${speech.spokenAt}|${speech.chamber ?? ''}`)
  return (
    <div>
      {groups.map((group, index) => {
        const head = group.items[0]
        if (!head) return null
        return (
          <section key={`${group.key}-${String(index)}`}>
            <div className="flex items-center justify-between gap-3 pt-4">
              <h2 className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className={HUB_CAPTION_CLASS}>{head.spokenAt ? longDay(head.spokenAt) : 'Dată indisponibilă'}</span>
                <ChamberMark chamber={head.chamber} />
              </h2>
              {head.isCanonical && head.sessionKey ? (
                <Link to="/parlament/stenograme/sedinte/$sessionKey" params={{ sessionKey: head.sessionKey }} className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline">
                  Toată ședința<span aria-hidden="true">&nbsp;→</span>
                </Link>
              ) : null}
            </div>
            <ol className={LIST_CLASS}>
              {group.items.map((speech) => (
                <SpeechRow key={speech.speechKey} speech={speech} />
              ))}
            </ol>
          </section>
        )
      })}
    </div>
  )
}

// ─────────────────────────────────────────────────────────── states ──

/** Rows not read yet, in the height the rows will take. */
export function ListPending({ rows = 8, label }: { readonly rows?: number; readonly label: string }) {
  return (
    <div className={cn('mt-6', LIST_CLASS)} aria-busy="true" aria-label={label}>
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
export function ListFailed({ title, onRetry, children }: { readonly title: string; readonly onRetry?: () => void; readonly children?: ReactNode }) {
  return (
    <div role="alert" className="mt-6 space-y-3 border-y py-5 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{title}</p>
      {children}
      {onRetry ? (
        <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:min-h-9">
          Încearcă din nou
        </button>
      ) : null}
    </div>
  )
}

export function ListEmpty({ children, onClear }: { readonly children: ReactNode; readonly onClear?: () => void }) {
  return (
    <div className="mt-6 border-y py-5 text-sm text-muted-foreground">
      <p>{children}</p>
      {onClear ? (
        <button type="button" onClick={onClear} className={cn(SHOW_MORE_CLASS, 'mt-1')}>
          Șterge filtrele
        </button>
      ) : null}
    </div>
  )
}

/** Under the rows: the next page for a signed-in reader, the sign-in control for everyone else (the first page stays). */
export function ListFoot({ gate, hasMore, isFetching, onMore, moreLabel }: { readonly gate: PagingGateState; readonly hasMore: boolean; readonly isFetching: boolean; readonly onMore: () => void; readonly moreLabel: string }) {
  if (gate === 'sign-in' || gate === 'renew') return <SignInToSeeMore state={gate} className="pt-4" />
  if (!hasMore) return null
  return (
    <button type="button" disabled={isFetching || gate !== 'open'} onClick={onMore} className={cn(SHOW_MORE_CLASS, 'disabled:opacity-50')}>
      {isFetching ? 'Se încarcă…' : moreLabel}
    </button>
  )
}
