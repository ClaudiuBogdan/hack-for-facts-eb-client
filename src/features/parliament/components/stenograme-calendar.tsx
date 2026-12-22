import { useMemo, useState } from 'react'
import { t } from '@lingui/core/macro'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import type { ParliamentSpeechActivity } from '@/schemas/parliament'
import { useParliamentSpeechActivity } from '../hooks/use-parliament-data'
import type { StenogrameModel } from '../hooks/use-stenograme-model'
import { isoOf } from '../lib/stenograme-dates'
import { MemberSpeechActivityHeatmap } from './member-speech-activity-heatmap'
import { STENOGRAME_CALENDAR_ID } from './stenograme-list-parts'

/**
 * The calendar of days with recorded turns (today's aggregate and chart), opened from the list's head line, above the
 * rows it filters. It counts TURNS: a sitting kept only as an official link lights no day, so a blank day says nothing
 * about whether a chamber sat (the info note says so).
 */

const ROLLING = 'ultimele-12-luni'

/** Today's day click: one day in the address; on interventions the year goes with it, because the list is bound to it. */
function selectDay(model: StenogrameModel, day: string | null) {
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

/** The calendar band; a click on a day filters the list to it. Reads only while open. */
export function StenogrameCalendar({ model }: { readonly model: StenogrameModel }) {
  const [period, setPeriod] = useState(ROLLING)
  const resolved = useMemo(() => windowOf(period, new Date()), [period])
  const firstYear = resolved.years[0] ?? resolved.anchorYear
  const both = resolved.years.length > 1
  // Year 0 leaves a read idle: the second year only when the window crosses one, and nothing before the speaker is known.
  const primary = useParliamentSpeechActivity(model.speakerReady ? firstYear : 0, model.activityFilter, model.q)
  const secondary = useParliamentSpeechActivity(model.speakerReady && both ? (resolved.years[1] ?? 0) : 0, model.activityFilter, model.q)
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

  // Under a speaker or words, only the years with turns of theirs: this read names them. The year shown stays listed.
  const withTurns = primary.data?.availableYears ?? []
  const listed = withTurns.length > 0 ? withTurns : model.years
  const years = [...new Set([...listed, ...(period === ROLLING ? [] : [Number(period)])])].sort((left, right) => right - left)
  const anchor = String(resolved.anchorYear)
  return (
    <section id={STENOGRAME_CALENDAR_ID} aria-label={t`Activitatea în plen pe zile`} className="mt-2 border-y py-4" data-steno-calendar>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className={HUB_CAPTION_CLASS}>{t`Zile cu intervenții consemnate`}</h2>
        <ChoiceSelect
          label={t`Perioada afișată`}
          value={period}
          onChange={setPeriod}
          groups={[{ options: [{ value: ROLLING, label: t`Ultimele 12 luni` }, ...years.map((year) => ({ value: String(year), label: String(year) }))] }]}
          triggerClassName="h-11 w-44 rounded-none px-2.5 text-sm shadow-none sm:h-10"
        />
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {t`Un pătrat este o zi; cu cât e mai închis, cu atât s-a vorbit mai mult. Alege o zi ca să vezi doar ce s-a spus atunci.`}
      </p>
      <div className="mt-3">
        <MemberSpeechActivityHeatmap
          activity={activity}
          selectedDay={model.selectedDay}
          onSelectDay={(day) => selectDay(model, day)}
          year={resolved.anchorYear}
          onSelectYear={(next) => setPeriod(String(next))}
          isLoading={!failed && (!model.speakerReady || primary.isLoading || (both && secondary.isLoading))}
          yearControl="none"
          window={{ startIso: resolved.startIso, endIso: resolved.endIso }}
          emptyLabel={
            failed
              ? t`Activitatea pe zile nu a putut fi încărcată.`
              : period === ROLLING
                ? t`Nicio intervenție în plen în ultimele 12 luni.`
                : t`Nicio intervenție în plen în ${anchor}.`
          }
        />
      </div>
    </section>
  )
}
