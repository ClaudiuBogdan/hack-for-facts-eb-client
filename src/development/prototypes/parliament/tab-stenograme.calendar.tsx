import { useMemo, useState } from 'react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { MemberSpeechActivityHeatmap } from '@/features/parliament/components/member-speech-activity-heatmap'
import { useParliamentSpeechActivity } from '@/features/parliament/hooks/use-parliament-data'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentSpeechActivity } from '@/schemas/parliament'
import { isoOf, monthBounds, monthShort, type StenoModel } from './tab-stenograme.model'

/**
 * Two ways to reach a date. `ActivityBand` is today's calendar of days (the same aggregate and the same chart),
 * opened from the list's head line. `ArchiveStrip` is the archive as two rows, the years and then the chosen year's
 * months: any month of any year is a first page, so it is open to a reader who is not signed in.
 *
 * Both stand on `parliamentSpeechActivity`, which counts TURNS per day: a sitting kept only as an official link has
 * no turns and lights no day. So neither prints a zero, and a month with no count can still be opened.
 */

const ROLLING = 'ultimele-12-luni'

/** Today's day click: one day in the address; on interventions the year goes with it, because the list is bound to it. */
function selectDay(model: StenoModel, day: string | null) {
  if (!day || model.selectedDay === day) {
    model.commit({ from: undefined, to: undefined })
    return
  }
  const dayYear = Number.parseInt(day.slice(0, 4), 10)
  model.commit({ from: day, to: day, ...(model.view === 'interventii' && Number.isFinite(dayYear) ? { an: dayYear } : {}) })
}

/** The days drawn: the last twelve months (two calendar years of the aggregate), or one calendar year. */
function windowOf(period: string, today: Date) {
  if (period !== ROLLING) {
    const year = Number(period)
    return { startIso: `${String(year)}-01-01`, endIso: `${String(year)}-12-31`, years: [year], anchorYear: year }
  }
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  const start = new Date(end)
  start.setUTCDate(1)
  start.setUTCMonth(start.getUTCMonth() - 11)
  return { startIso: isoOf(start), endIso: isoOf(end), years: [...new Set([start.getUTCFullYear(), end.getUTCFullYear()])], anchorYear: end.getUTCFullYear() }
}

/** The calendar of days with recorded turns; a click on a day filters the list to it (today's panel, in the page's own frame). */
export function ActivityBand({ model, id }: { readonly model: StenoModel; readonly id: string }) {
  const [period, setPeriod] = useState(ROLLING)
  const resolved = useMemo(() => windowOf(period, new Date()), [period])
  const firstYear = resolved.years[0] ?? resolved.anchorYear
  const primary = useParliamentSpeechActivity(firstYear, model.activityFilter, model.q)
  const secondary = useParliamentSpeechActivity(resolved.years[1] ?? firstYear, model.activityFilter, model.q)
  const both = resolved.years.length > 1
  // A window over two years is drawn only when both have answered: a missing year would read as silent days.
  const incomplete = primary.data === undefined || (both && secondary.data === undefined)
  const failed = primary.isError || (both && secondary.isError)

  const activity = useMemo<ParliamentSpeechActivity | undefined>(() => {
    if (incomplete || !primary.data) return undefined
    const days = new Map<string, ParliamentSpeechActivity['days'][number]>()
    for (const part of [primary.data, secondary.data]) for (const day of part?.days ?? []) days.set(day.date, day)
    return {
      ...primary.data,
      year: resolved.anchorYear,
      days: [...days.values()].filter((day) => day.date >= resolved.startIso && day.date <= resolved.endIso).sort((left, right) => left.date.localeCompare(right.date)),
    }
  }, [incomplete, primary.data, secondary.data, resolved])

  const years = [...model.years].sort((left, right) => right - left)
  return (
    <section id={id} aria-label="Activitatea în plen pe zile" className="mt-2 border-y py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className={HUB_CAPTION_CLASS}>Zile cu intervenții consemnate</h2>
        <ChoiceSelect
          label="Perioada afișată"
          value={period}
          onChange={setPeriod}
          groups={[{ options: [{ value: ROLLING, label: 'Ultimele 12 luni' }, ...years.map((year) => ({ value: String(year), label: String(year) }))] }]}
          triggerClassName="h-11 w-44 rounded-none px-2.5 text-sm shadow-none sm:h-10"
        />
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Un pătrat este o zi; cu cât e mai închis, cu atât s-a vorbit mai mult. Alege o zi ca să vezi doar ce s-a spus atunci.</p>
      <div className="mt-3">
        <MemberSpeechActivityHeatmap
          activity={activity}
          selectedDay={model.selectedDay}
          onSelectDay={(day) => selectDay(model, day)}
          year={resolved.anchorYear}
          onSelectYear={(next) => setPeriod(String(next))}
          isLoading={!failed && (primary.isLoading || (both && secondary.isLoading))}
          yearControl="none"
          window={{ startIso: resolved.startIso, endIso: resolved.endIso }}
          emptyLabel={failed ? 'Activitatea pe zile nu a putut fi încărcată.' : period === ROLLING ? 'Nicio intervenție în plen în ultimele 12 luni.' : `Nicio intervenție în plen în ${String(resolved.anchorYear)}.`}
        />
      </div>
    </section>
  )
}

// ────────────────────────────────────────────── the archive: years, months ──

const RECENT_YEARS = 12
const OLDER = 'mai-vechi'
const CELL_CLASS = 'inline-flex min-h-11 shrink-0 items-center justify-center border bg-background px-3 text-sm tabular-nums transition-colors hover:bg-muted sm:min-h-10'
const CHOSEN_CLASS = 'border-primary bg-primary/5 font-semibold text-foreground'

/**
 * The archive as two rows. The years, latest first (the twelve latest as cells, the older ones in one select; the
 * row scrolls sideways on a phone), with „Toți anii" where the list allows it (sittings); then, once a year is
 * chosen, its twelve months, each with the number of days that have recorded turns. A month is a `from`/`to` pair
 * in the address, like any period.
 */
export function ArchiveStrip({ model }: { readonly model: StenoModel }) {
  const { search, view, commit } = model
  const sittings = view === 'sedinte'
  // On interventions the year is always set (the list is bound to it); on sittings only when the reader chose one.
  const chosenYear = sittings ? search.an : model.year
  const years = [...new Set([...model.years, ...(chosenYear === undefined ? [] : [chosenYear])])].sort((left, right) => right - left)
  // The twelve latest years as cells; the older ones in one select, so the row stays one line from `sm`.
  const recent = years.slice(0, RECENT_YEARS)
  const older = years.slice(RECENT_YEARS)
  // The same key as the model's bootstrap read when a year is in the address: no second request.
  const activity = useParliamentSpeechActivity(chosenYear ?? 0, model.activityFilter, model.q)
  // The aggregate has no availability field: with that filter on, its counts would describe another list.
  const counted = !(sittings && search.disponibilitate)
  const daysByMonth = useMemo(() => {
    const counts = new Map<number, number>()
    for (const day of activity.data?.days ?? []) {
      const month = Number(day.date.slice(5, 7))
      counts.set(month, (counts.get(month) ?? 0) + 1)
    }
    return counts
  }, [activity.data])
  const now = new Date()
  const thisYear = now.getFullYear()
  const thisMonth = now.getMonth() + 1

  return (
    <div className="mt-3 space-y-2" data-steno-archive>
      <div role="group" aria-label="Anul" className="-mx-5 flex gap-1.5 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {sittings ? (
          <button type="button" aria-pressed={chosenYear === undefined} onClick={() => commit({ an: undefined, from: undefined, to: undefined })} className={cn(CELL_CLASS, chosenYear === undefined && CHOSEN_CLASS)}>
            Toți anii
          </button>
        ) : null}
        {recent.map((year) => (
          <button key={year} type="button" aria-pressed={chosenYear === year} onClick={() => commit({ an: year, from: undefined, to: undefined })} className={cn(CELL_CLASS, chosenYear === year && CHOSEN_CLASS)}>
            {year}
          </button>
        ))}
        {older.length > 0 ? (
          <ChoiceSelect
            label="Un an mai vechi"
            value={chosenYear !== undefined && older.includes(chosenYear) ? String(chosenYear) : OLDER}
            onChange={(next) => {
              if (next !== OLDER) commit({ an: Number(next), from: undefined, to: undefined })
            }}
            groups={[{ options: [{ value: OLDER, label: `${String(older[older.length - 1])}–${String(older[0])}`, disabled: true }, ...older.map((year) => ({ value: String(year), label: String(year) }))] }]}
            triggerClassName={cn('h-11 w-32 shrink-0 rounded-none px-2.5 text-sm tabular-nums shadow-none sm:h-10', chosenYear !== undefined && older.includes(chosenYear) && CHOSEN_CLASS)}
          />
        ) : null}
      </div>
      {chosenYear !== undefined ? (
        <div>
          <div role="group" aria-label={`Lunile anului ${String(chosenYear)}`} className="grid grid-cols-6 gap-1.5 lg:grid-cols-12">
            {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => {
              const bounds = monthBounds(chosenYear, month)
              const chosen = search.from === bounds.from && search.to === bounds.to
              const future = chosenYear > thisYear || (chosenYear === thisYear && month > thisMonth)
              const days = counted ? daysByMonth.get(month) : undefined
              return (
                <button
                  key={month}
                  type="button"
                  aria-pressed={chosen}
                  disabled={future}
                  onClick={() => commit(chosen ? { from: undefined, to: undefined } : { an: chosenYear, from: bounds.from, to: bounds.to })}
                  className={cn(CELL_CLASS, 'flex-col gap-0 px-1 py-1 leading-tight disabled:opacity-40 disabled:hover:bg-background', chosen && CHOSEN_CLASS)}
                >
                  <span>{monthShort(month)}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {days ? (
                      <>
                        {days}
                        <span className="hidden lg:inline"> {days === 1 ? 'zi' : 'zile'}</span>
                      </>
                    ) : (
                      '\u00a0'
                    )}
                  </span>
                </button>
              )
            })}
          </div>
          {counted ? <p className="mt-1.5 text-xs text-muted-foreground">Cifra de sub lună: zile cu intervenții consemnate.</p> : null}
        </div>
      ) : null}
    </div>
  )
}
