import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentStenogramSession } from '@/schemas/parliament'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import { monthTitle, weekdayAndDay } from '../lib/stenograme-dates'
import { sessionTimeSpan, sourceLinkLabel, sourcePrecisionNote, stenogramAvailabilityLabel, yieldsReading } from '../lib/stenogram-presentation'
import { ChamberMark } from './parliament-list-kit'
import { toMarkChamber } from '../lib/stenograme-labels'
import { AssemblyMark, StenogrameSourceLink } from './stenograme-list-parts'

/**
 * The sittings as a journal (design B, 9 Dec 2026): one row per day, one column per assembly. From `lg` it is a table
 * whose column heads name the assemblies, so a cell holds only the hours and the counts; on a phone the same table is
 * stacked: the day, then its sittings, each with its assembly's name. With one chamber chosen only its column is
 * drawn. A cell with no sitting is left empty: it claims nothing (the info note says so).
 *
 * Rows come in the order served (latest first) and are grouped by consecutive month and day; nothing is re-sorted or
 * matched on the client. A joint sitting kept by both chambers is served once, with its other captures named by the
 * server (`alternateCaptureKeys`).
 */

const COLUMNS = ['camera_deputatilor', 'senat', 'comun'] as const
type Column = (typeof COLUMNS)[number]
/** A chamber the three columns do not name goes under the joint column, with its own name printed. */
const columnOf = (chamber: string): Column => COLUMNS.find((column) => column === chamber) ?? 'comun'

const NO_DATE = 'fara-data'
const MAIN_CLASS = 'group flex min-h-11 min-w-0 flex-1 px-1 transition-colors'

type Run<T> = { readonly key: string; readonly items: readonly T[] }

/** Consecutive rows with one key, in the order served: nothing is re-sorted. */
function runs<T>(rows: readonly T[], keyOf: (row: T) => string): Run<T>[] {
  const groups: { key: string; items: T[] }[] = []
  for (const row of rows) {
    const key = keyOf(row)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(row)
    else groups.push({ key, items: [row] })
  }
  return groups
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
export function SittingFacts({ session }: { readonly session: ParliamentStenogramSession }) {
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 text-xs tabular-nums text-muted-foreground">
      {session.speechCount > 0 ? (
        <span>
          {plural(session.speechCount, { one: '# intervenție', few: '# intervenții', other: '# de intervenții' })} ·{' '}
          {plural(session.speakerCount, { one: '# vorbitor', few: '# vorbitori', other: '# de vorbitori' })}
        </span>
      ) : null}
      <AvailabilityMark availability={session.availability} />
    </span>
  )
}

/** The reading of a sitting, or plain text where no reading is served (the source link beside it is then the way on). */
function SittingMain({ session, children }: { readonly session: ParliamentStenogramSession; readonly children: ReactNode }) {
  const className = cn(MAIN_CLASS, 'flex-col justify-center py-1.5')
  if (!yieldsReading(session.availability)) return <div className={className}>{children}</div>
  return (
    <Link
      to="/parlament/stenograme/sedinte/$sessionKey"
      params={{ sessionKey: session.sessionKey }}
      search={withParliamentSiteKeys({})}
      className={cn(className, 'hover:bg-muted/40')}
    >
      {children}
    </Link>
  )
}

/** Which chamber kept another capture of this sitting, from the server's key. */
function captureSourceLabel(sessionKey: string): string {
  if (sessionKey.startsWith('senat:')) return t`Senat`
  if (sessionKey.startsWith('cdep:')) return t`Camera Deputaților`
  return t`altă captură`
}

/**
 * The same sitting's other captures (a joint sitting kept by both chambers, or the same chamber twice), quiet, under
 * the cell: the list shows the server's preferred copy and never merges or hides the others by itself.
 */
export function OtherCaptures({ keys }: { readonly keys: readonly string[] }) {
  if (keys.length === 0) return null
  return (
    <p className="flex flex-wrap items-center gap-x-2 px-1 pb-1 text-xs text-muted-foreground" data-steno-alternates>
      <span>{plural(keys.length, { one: 'Altă captură a ședinței:', few: 'Alte capturi ale ședinței:', other: 'Alte capturi ale ședinței:' })}</span>
      {keys.map((key) => {
        const source = captureSourceLabel(key)
        return (
          <Link
            key={key}
            to="/parlament/stenograme/sedinte/$sessionKey"
            params={{ sessionKey: key }}
            search={withParliamentSiteKeys({})}
            aria-label={t`Captura aceleiași ședințe: ${source}`}
            className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground lg:min-h-6"
          >
            {source}
          </Link>
        )
      })}
    </p>
  )
}

function JournalEntry({ session }: { readonly session: ParliamentStenogramSession }) {
  const span = sessionTimeSpan(session)
  // From `lg` the column head names a known assembly; a chamber the columns do not name keeps its name in the cell.
  const known = toMarkChamber(session.chamber) !== undefined
  return (
    <div data-steno-row data-session-key={session.sessionKey}>
      <div className="flex items-stretch">
        <SittingMain session={session}>
          <span className="flex min-w-0 flex-wrap items-center gap-x-3">
            <span className={known ? 'lg:hidden' : undefined}>
              <AssemblyMark chamber={session.chamber} />
            </span>
            <span className="text-sm font-medium tabular-nums text-foreground underline-offset-4 group-hover:underline">
              {span ?? (yieldsReading(session.availability) ? t`Citește stenograma` : t`Fără oră publicată`)}
            </span>
          </span>
          <SittingFacts session={session} />
        </SittingMain>
        <StenogrameSourceLink href={session.sourceUrl} label={sourceLinkLabel(session.sourceSystem, session.sourceUrlKind)} note={sourcePrecisionNote(session.sourceUrlKind)} />
      </div>
      <OtherCaptures keys={session.alternateCaptureKeys ?? []} />
    </div>
  )
}

export function StenogrameJournal({ sessions, chamber }: { readonly sessions: readonly ParliamentStenogramSession[]; readonly chamber?: Column }) {
  const locale = useParliamentLocale()
  const columns: readonly Column[] = chamber ? [chamber] : COLUMNS
  const months = runs(sessions, (session) => session.sessionDate?.slice(0, 7) ?? NO_DATE)
  return (
    <table className="mt-2 block w-full border-collapse text-left lg:table lg:table-fixed" data-steno-journal>
      <caption className="sr-only">
        <Trans>Ședințele în plen, pe zile, cele mai recente primele</Trans>
      </caption>
      <thead className="hidden lg:table-header-group">
        <tr>
          <th scope="col" className="w-44 px-1 pb-2 pt-4 text-xs font-normal text-muted-foreground">
            <Trans>Ziua</Trans>
          </th>
          {columns.map((column) => {
            const mark = toMarkChamber(column)
            return (
              <th key={column} scope="col" className="px-1 pb-2 pt-4 font-normal">
                {mark ? <ChamberMark chamber={mark} /> : null}
              </th>
            )
          })}
        </tr>
      </thead>
      {months.map((month, monthIndex) => (
        <tbody key={`${month.key}-${String(monthIndex)}`} className="block border-b border-border/70 lg:table-row-group">
          <tr className="block lg:table-row">
            {/* The month as a heading in its own row (a table cell may hold one), so a reader can jump month to month. */}
            <td colSpan={columns.length + 1} className={cn('block px-1 pb-2 lg:table-cell', monthIndex === 0 ? 'pt-2' : 'pt-6')}>
              <h2 className={HUB_CAPTION_CLASS}>{month.key === NO_DATE ? t`Fără dată publicată în sursă` : monthTitle(month.key, locale)}</h2>
            </td>
          </tr>
          {runs(month.items, (session) => session.sessionDate ?? NO_DATE).map((day, dayIndex) => (
            <tr key={`${day.key}-${String(dayIndex)}`} className="block border-t border-border/70 py-1.5 lg:table-row lg:py-0">
              <th scope="row" className={cn('px-1 pt-1.5 text-left align-top text-sm font-medium text-foreground lg:table-cell lg:py-3', day.key === NO_DATE ? 'hidden' : 'block')}>
                {day.key === NO_DATE ? (
                  // The group's heading says it once; the row's day cell stays empty for the eye.
                  <span className="sr-only">{t`Fără dată publicată`}</span>
                ) : (
                  weekdayAndDay(day.key, locale)
                )}
              </th>
              {columns.map((column) => {
                const entries = day.items.filter((session) => columnOf(session.chamber) === column)
                return (
                  <td key={column} className={cn('min-w-0 align-top lg:table-cell', entries.length === 0 ? 'hidden' : 'block')}>
                    {entries.map((session) => (
                      <JournalEntry key={session.sessionKey} session={session} />
                    ))}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  )
}
