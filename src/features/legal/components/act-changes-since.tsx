import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { useLingui } from '@lingui/react'
import { plural, t } from '@lingui/core/macro'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import type { LegalActDetail, LegalTimelineEntry } from '@/schemas/legal'
import { EARLIEST_DAY_ASKED } from '@/schemas/legal-search'
import { Button } from '@/components/ui/button'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import { cn } from '@/lib/utils'
import { changesSince, type ChangesSince } from '../lib/act-changes-since'
import { LEGAL_CHANGES_KNOWN_UNTIL } from '../lib/act-data-limit'
import { bridgeCovers } from '../lib/act-facts'
import { isWithheld } from '../lib/act-withheld'
import { bucharestToday } from '../lib/legal-coverage'
import { formatLegalDate } from '../lib/legal-format'
import { leaveDay } from '../lib/link-language'
import { ActTimelineLine } from './act-timeline-line'
import { ACT_COLUMN, ACT_CONTROL, ACT_GRID, ACT_GRID_THREE, ACT_RECORD_MORE, ACT_TITLE_ID } from './reader/act-page-grid'

type Props = {
  readonly act: LegalActDetail
  /** `?de=` — a day of the calendar, or nothing asked. */
  readonly since?: string | undefined
  /** The day in Bucharest, as the loader read it: the server's render and the browser's first one say the same. */
  readonly today?: string | undefined
}

/** The clock is read when the reader comes back to the page, and once a minute: a page left in sight takes up the new day. */
const CLOCK_EVERY_MS = 60_000
const onClock = (changed: () => void) => {
  document.addEventListener('visibilitychange', changed)
  const timer = window.setInterval(changed, CLOCK_EVERY_MS)
  return () => {
    document.removeEventListener('visibilitychange', changed)
    window.clearInterval(timer)
  }
}

/** A click that moves this tab, not one that opens another. */
const opensHere = (event: MouseEvent): boolean => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

/** The day in Bucharest: the loader's for the first render, then the clock's (`onClock`). */
const useBucharestDay = (loaded: string | undefined): string =>
  useSyncExternalStore(onClock, () => bucharestToday(), () => loaded ?? bucharestToday())

/**
 * What was recorded for this act since a day the reader chooses (owner, 31 December 2026), near the head: the question of
 * a reader who comes back to a law. The day is in the address, so the answer can be sent and Back takes it away, and the
 * server's page holds it. RECORDED changes: never what was in force on that day, nor how the words read then. The whole
 * record stays in „Fișa actului".
 *
 * Nothing is asked of an act with no recorded change, nor of one whose facts the API leaves out. Keyed by the act: a day
 * typed and not asked, or a list shown whole, is not the next act's.
 */
export function ActChangesSince({ act, since, today: loaded }: Props) {
  const { i18n } = useLingui()
  const navigate = useNavigate()
  const search = useRouterState({ select: (state) => state.location.search as Record<string, unknown> })
  const today = useBucharestDay(loaded)
  const field = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const shownFor = useRef(since)
  const cleared = useRef(false)
  // The address moved without the field (Back, a link): the field follows it. Not on the first render: a day typed
  // before the scripts ran stays. When the reader took the day out and what held the focus went with it, the focus goes
  // to the field, or to the act's title where the question has nothing left to ask and is gone.
  useEffect(() => {
    if (shownFor.current === since) return
    shownFor.current = since
    if (field.current !== null) field.current.value = since ?? ''
    if (!cleared.current) return
    cleared.current = false
    if (document.activeElement === document.body) (field.current ?? document.getElementById(ACT_TITLE_ID))?.focus()
  }, [since])

  // As the record's own row reads it (`ActTimelineBand`): an empty list that nobody vouches for is no list.
  const vouched = act.timeline !== null && (act.timeline.length > 0 || act.timelineComplete !== null)
  const timeline = bridgeCovers(act, 'timeline') && vouched ? act.timeline : null
  if (isWithheld(act) || (since === undefined && (timeline === null || timeline.length === 0))) return null

  const answer = since === undefined ? null : answerSince({ timeline, complete: act.timelineComplete, since, today, locale: i18n.locale })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const day = field.current?.value || undefined
    if (day === since) return
    cleared.current = day === undefined
    void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, de: day })) as never, resetScroll: false })
  }
  // What the address already holds, written as the router writes it: the form keeps it when no script runs.
  const kept = [...new URLSearchParams(stringifyAppSearch(leaveDay(search)))]

  return (
    <section aria-labelledby={titleId} className={cn(ACT_GRID, ACT_GRID_THREE, 'bg-background pb-7 sm:pb-9', since === undefined && 'print:hidden')}>
      <div className={cn(ACT_COLUMN, 'text-sm leading-6 lg:col-start-2')}>
        <h2 id={titleId} className="font-medium text-foreground">
          {t`Ce schimbări sunt înregistrate de la o anumită zi?`}
        </h2>
        {/* A form of the page's own address, so it also works before the scripts run. */}
        <form method="get" onSubmit={submit} className="mt-2 flex flex-wrap items-center gap-2 print:hidden">
          {kept.map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <input
            ref={field}
            type="date"
            name="de"
            aria-label={t`De la data de`}
            defaultValue={since}
            min={EARLIEST_DAY_ASKED}
            max={today}
            className={cn(ACT_CONTROL, 'min-w-40 rounded-md border bg-background px-2.5 text-base sm:text-sm')}
          />
          <Button type="submit" variant="outline" className={ACT_CONTROL}>
            {t`Arată`}
          </Button>
          {since !== undefined ? (
            <Button asChild variant="ghost" className={ACT_CONTROL}>
              {/* `exact`: the address without the day is another one, not the page the reader is on. */}
              <Link to="." search={leaveDay as never} activeOptions={{ exact: true }} resetScroll={false} onClick={(event) => void (cleared.current = opensHere(event))}>
                {t`Șterge data`}
              </Link>
            </Button>
          ) : null}
        </form>
        {/* Always here, so that a screen reader hears the answer when it changes. */}
        <p role="status" className={cn('text-foreground', answer !== null && 'mt-3')}>
          {answer?.said.join(' ')}
        </p>
        {answer?.changes ? (
          // Keyed by the day: a list shown whole for one is not so for the next.
          <div key={since}>
            {/* The server dates an event by the act that made it: what each change itself applies from can be another day. */}
            <p className="mt-1 text-muted-foreground">
              {t`De regulă, ziua unei schimbări este cea în care a intrat în vigoare actul care o face. Unele prevederi se aplică de la altă dată.`}
            </p>
            <Lines entries={answer.changes.past} />
            <Lines entries={answer.changes.coming} title={t`Cu dată viitoare`} />
            <Lines entries={answer.changes.undated} title={t`Fără dată cunoscută`} />
          </div>
        ) : null}
      </div>
    </section>
  )
}

type Answer = {
  /** The answer in sentences. */
  readonly said: readonly string[]
  readonly changes: ChangesSince | null
}

function answerSince({ timeline, complete, since, today, locale }: {
  readonly timeline: readonly LegalTimelineEntry[] | null
  readonly complete: boolean | null
  readonly since: string
  readonly today: string
  readonly locale: string
}): Answer {
  if (timeline === null) return { said: [t`Istoricul acestui act nu este disponibil aici.`], changes: null }
  if (since > today) return { said: [t`Ziua aleasă este în viitor. Alege o zi până azi, inclusiv.`], changes: null }

  const changes = changesSince(timeline, since, today)
  const day = formatLegalDate(since, locale)
  const said: string[] = []
  if (changes.past.length > 0) {
    said.push(
      plural(changes.past.length, {
        one: `De la ${day} până azi: o schimbare înregistrată.`,
        few: `De la ${day} până azi: # schimbări înregistrate.`,
        other: `De la ${day} până azi: # de schimbări înregistrate.`,
      }),
    )
  } else {
    said.push(t`În istoricul disponibil nu apar schimbări datate între ${day} și azi.`)
    // „None" is where the limit matters most; beside changes, the head's own line, just above, says it.
    if (LEGAL_CHANGES_KNOWN_UNTIL !== null) {
      const limit = formatLegalDate(LEGAL_CHANGES_KNOWN_UNTIL, locale)
      said.push(t`Cele publicate după ${limit} pot lipsi.`)
    }
  }
  if (complete === null) said.push(t`Nu știm dacă lista este completă.`)
  if (complete === false) said.push(t`Lista nu este completă: actul are mai multe evenimente decât s-au putut încărca.`)
  return { said, changes }
}

const FIRST = 12
const MORE = 50

/** The longest records hold hundreds of events: twelve at first, then fifty at a time, the focus on the first one added. All of them on paper. */
function Lines({ entries, title }: { readonly entries: readonly LegalTimelineEntry[]; readonly title?: string }) {
  const [shown, setShown] = useState(FIRST)
  const firstAdded = useRef<HTMLLIElement>(null)
  const titleId = useId()
  if (entries.length === 0) return null
  const next = Math.min(MORE, entries.length - shown)
  const more = () => {
    flushSync(() => setShown(shown + MORE))
    firstAdded.current?.focus()
  }
  return (
    <div className="mt-2">
      {title !== undefined ? <h3 id={titleId} className="pt-2 font-medium text-foreground">{title}</h3> : null}
      <ol className="divide-y">
        {entries.map((entry, index) => (
          <ActTimelineLine
            key={`${entry.label}-${entry.effectiveDate}-${index}`}
            ref={index === shown - MORE ? firstAdded : undefined}
            entry={entry}
            linked
            onPaperOnly={index >= shown}
          />
        ))}
      </ol>
      {next > 0 ? (
        // Three lists can offer the same „Arată încă 50": under a title, the button names it.
        <button type="button" onClick={more} aria-describedby={title === undefined ? undefined : titleId} className={cn(ACT_RECORD_MORE, 'print:hidden')}>
          {t`Arată încă ${next}`}
        </button>
      ) : null}
    </div>
  )
}
