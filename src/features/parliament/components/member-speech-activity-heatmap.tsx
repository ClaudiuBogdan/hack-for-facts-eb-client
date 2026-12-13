import { plural, t } from '@lingui/core/macro'
import { useMemo } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type {
  ParliamentMemberSpeechActivity,
  ParliamentMemberSpeechActivityDay,
} from '@/schemas/parliament'
import { formatActivityDate } from '../lib/activity-heatmap-format'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import {
  speechBucketFor,
  buildWindowGrid,
  buildYearGrid,
  EN_WEEKDAY_LABELS,
  RO_WEEKDAY_LABELS,
} from '../lib/vote-activity-grid'
import {
  PARLIAMENT_HEATMAP_RAMP,
  parliamentHeatmapEmptyCellClassName,
} from '../lib/hub-theme'
import { ParliamentYearCombobox } from './parliament-year-combobox'

/** Weekday rows that get a printed letter (Luni / Miercuri / Vineri). */
const LABELLED_WEEKDAY_ROWS = new Set([0, 2, 4])

type Props = {
  readonly activity: ParliamentMemberSpeechActivity | undefined
  readonly selectedDay?: string
  readonly onSelectDay: (day: string | null) => void
  readonly year: number
  readonly onSelectYear: (year: number) => void
  readonly isLoading: boolean
  /**
   * `'none'` when the surrounding page already owns the year control (the
   * stenograme toolbar does). Two year pickers on one screen that drive the
   * same URL param is a bug, not redundancy.
   */
  readonly yearControl?: 'inline' | 'none'
  /**
   * Draw an arbitrary INCLUSIVE window instead of the calendar year — what a
   * rolling "last 12 months" needs, since it crosses a new year halfway.
   * `year` still names the fallback empty state and the inline picker.
   */
  readonly window?: { readonly startIso: string; readonly endIso: string }
  /** Sentence for "nothing here", which a window phrases differently. */
  readonly emptyLabel?: string
}

/** GitHub-style calendar heatmap of a member's per-day speech turns for a year. */
export function MemberSpeechActivityHeatmap({
  activity,
  selectedDay,
  onSelectDay,
  year,
  onSelectYear,
  isLoading,
  yearControl = 'inline',
  window: dayWindow,
  emptyLabel,
}: Props) {
  const locale = useParliamentLocale()
  const grid = useMemo(
    () => (dayWindow ? buildWindowGrid({ ...dayWindow, locale }) : buildYearGrid(year, locale)),
    [dayWindow, year, locale],
  )
  const dayMap = useMemo(() => {
    const map = new Map<string, ParliamentMemberSpeechActivityDay>()
    for (const day of activity?.days ?? []) map.set(day.date, day)
    return map
  }, [activity])

  const years = useMemo(() => {
    const list = [...(activity?.availableYears ?? [])]
    if (!list.includes(year)) list.push(year)
    return list.sort((a, b) => b - a)
  }, [activity, year])

  const hasActivity = (activity?.days.length ?? 0) > 0

  return (
    <div className="space-y-4">
      {/* One fixed-size, keyboard-navigable control instead of the column of
          year buttons this used to carry — that list grew every year, pushed
          the grid sideways on desktop and wrapped on mobile. */}
      {yearControl === 'inline' ? (
        <ParliamentYearCombobox
          id="speech-activity-year"
          years={years}
          value={year}
          onChange={(next) => {
            if (next !== undefined) onSelectYear(next)
          }}
        />
      ) : null}

      <div className="flex flex-col gap-4">
        <div className="min-w-0 flex-1">
          {isLoading ? (
            <Skeleton className="h-32 w-full rounded-none" />
          ) : !hasActivity ? (
            <p className="text-base leading-7 text-parliament-muted">
              {emptyLabel ?? t`Nicio intervenție în plen în ${String(year)}.`}
            </p>
          ) : (
            <TooltipProvider delayDuration={100}>
              <div className="overflow-x-auto pb-2">
                <div className="inline-flex flex-col gap-1">
                  {/* Month labels row, aligned to their week column. */}
                  <div className="flex gap-[3px] pl-8">
                    {grid.weeks.map((_, columnIndex) => {
                      const label = grid.monthLabels.find(
                        (m) => m.columnIndex === columnIndex,
                      )
                      return (
                        <div
                          key={columnIndex}
                          className="h-4 w-3 shrink-0 text-[11px] leading-4 text-parliament-muted"
                        >
                          {label ? (
                            <span className="whitespace-nowrap">{label.label}</span>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>

                  <div className="flex gap-[3px]">
                    {/* Weekday-letter column (L / M / V shown sparsely). */}
                    <div className="mr-1 flex w-7 shrink-0 flex-col gap-[3px]">
                      {(locale === 'en' ? EN_WEEKDAY_LABELS : RO_WEEKDAY_LABELS).map((label, row) => (
                        <div
                          key={row}
                          className="h-3 text-[10px] leading-3 text-parliament-muted"
                        >
                          {LABELLED_WEEKDAY_ROWS.has(row) ? label : ''}
                        </div>
                      ))}
                    </div>

                    {grid.weeks.map((week, columnIndex) => (
                      <div key={columnIndex} className="flex flex-col gap-[3px]">
                        {week.days.map((cell) => {
                          if (!cell.inYear) {
                            return (
                              <div key={cell.isoDate} className="h-3 w-3 shrink-0" />
                            )
                          }
                          const day = dayMap.get(cell.isoDate)
                          const total = day?.total ?? 0
                          const bucket = speechBucketFor(total)
                          const isSelected = cell.isoDate === selectedDay
                          const selectionRing = isSelected
                            ? 'ring-2 ring-parliament-fg'
                            : ''

                          if (total === 0 || !day) {
                            return (
                              <div
                                key={cell.isoDate}
                                className={cn(
                                  'h-3 w-3 shrink-0',
                                  parliamentHeatmapEmptyCellClassName,
                                  selectionRing,
                                )}
                              />
                            )
                          }

                          const count = plural(total, { one: '# intervenție', few: '# intervenții', other: '# de intervenții' })
                          const label = `${formatActivityDate(cell.isoDate, locale)} — ${count}`
                          return (
                            <Tooltip key={cell.isoDate}>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={label}
                                  title={label}
                                  onClick={() => onSelectDay(cell.isoDate)}
                                  className={cn(
                                    'h-3 w-3 shrink-0 rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus',
                                    selectionRing,
                                  )}
                                  style={{
                                    backgroundColor: PARLIAMENT_HEATMAP_RAMP[bucket - 1],
                                  }}
                                />
                              </TooltipTrigger>
                              <TooltipContent className="rounded-none bg-parliament-ink text-white">
                                <p className="font-semibold">{formatActivityDate(cell.isoDate, locale)}</p>
                                <p className="mb-1 text-[11px] text-white/80">
                                  {count}
                                </p>
                                <p className="text-[11px] text-white/80">
                                  {t`Cameră proprie ${day.proprie} · Ședințe comune ${day.comun}`}
                                </p>
                              </TooltipContent>
                            </Tooltip>
                          )
                        })}
                      </div>
                    ))}
                  </div>

                  {/* Legend: Mai puține [5 squares] Mai multe. */}
                  <div className="mt-2 flex items-center gap-2 pl-8 text-[11px] text-parliament-muted">
                    <span>{t`Mai puține`}</span>
                    <span className={cn('inline-block h-3 w-3', parliamentHeatmapEmptyCellClassName)} />
                    {PARLIAMENT_HEATMAP_RAMP.map((color) => (
                      <span
                        key={color}
                        className="inline-block h-3 w-3"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                    <span>{t`Mai multe`}</span>
                  </div>
                </div>
              </div>
            </TooltipProvider>
          )}
        </div>
      </div>
    </div>
  )
}
