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
  MemberVoteChoice,
  ParliamentMemberVoteActivity,
  ParliamentMemberVoteActivityDay,
} from '@/schemas/parliament'
import { formatActivityDate } from '../lib/activity-heatmap-format'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { memberChoiceLabel } from '../lib/vote-position-labels'
import {
  getVoteChoiceAccentColor,
} from '../lib/formatting'
import {
  bucketFor,
  buildYearGrid,
  EN_WEEKDAY_LABELS,
  RO_WEEKDAY_LABELS,
} from '../lib/vote-activity-grid'
import {
  PARLIAMENT_HEATMAP_RAMP,
  parliamentHeatmapEmptyCellClassName,
} from '../lib/hub-theme'

/** Weekday rows that get a printed letter (Luni / Miercuri / Vineri). */
const LABELLED_WEEKDAY_ROWS = new Set([0, 2, 4])

/** A vote-choice breakdown line in the cell tooltip. */
const TOOLTIP_CHOICES: readonly MemberVoteChoice[] = [
  'pentru',
  'impotriva',
  'abtinere',
  'nu_a_votat',
]

type Props = {
  readonly activity: ParliamentMemberVoteActivity | undefined
  readonly selectedDay?: string
  readonly onSelectDay: (day: string | null) => void
  readonly year: number
  readonly onSelectYear: (year: number) => void
  readonly isLoading: boolean
}

function choiceCount(
  day: ParliamentMemberVoteActivityDay,
  choice: MemberVoteChoice,
): number {
  switch (choice) {
    case 'pentru':
      return day.pentru
    case 'impotriva':
      return day.impotriva
    case 'abtinere':
      return day.abtinere
    case 'nu_a_votat':
      return day.nuAVotat
  }
}

function YearSelector({
  years,
  year,
  onSelectYear,
  orientation,
}: {
  readonly years: readonly number[]
  readonly year: number
  readonly onSelectYear: (year: number) => void
  readonly orientation: 'horizontal' | 'vertical'
}) {
  return (
    <div
      className={cn(
        'flex gap-2',
        orientation === 'vertical' ? 'flex-col' : 'flex-row flex-wrap',
      )}
      role="group"
      aria-label={t`Alege anul`}
    >
      {years.map((option) => {
        const active = option === year
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onSelectYear(option)}
            className={cn(
              'rounded-none border-2 px-4 py-1 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus',
              active
                ? 'border-parliament-link bg-parliament-action text-white'
                : 'border-parliament-border text-parliament-fg hover:bg-parliament-surface',
            )}
          >
            {option}
          </button>
        )
      })}
    </div>
  )
}

/** GitHub-style calendar heatmap of a member's per-day vote counts for a year. */
export function MemberVoteActivityHeatmap({
  activity,
  selectedDay,
  onSelectDay,
  year,
  onSelectYear,
  isLoading,
}: Props) {
  const locale = useParliamentLocale()
  const grid = useMemo(() => buildYearGrid(year, locale), [year, locale])
  const dayMap = useMemo(() => {
    const map = new Map<string, ParliamentMemberVoteActivityDay>()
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
      {/* Below lg: year selector as a horizontal row above the grid. */}
      <div className="lg:hidden">
        <YearSelector
          years={years}
          year={year}
          onSelectYear={onSelectYear}
          orientation="horizontal"
        />
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          {isLoading ? (
            <Skeleton className="h-32 w-full rounded-none" />
          ) : !hasActivity ? (
            <p className="text-base leading-7 text-parliament-muted">
              {t`Nicio activitate de vot în ${year}.`}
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
                            <span className="whitespace-nowrap">
                              {label.label}
                            </span>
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
                      <div
                        key={columnIndex}
                        className="flex flex-col gap-[3px]"
                      >
                        {week.days.map((cell) => {
                          if (!cell.inYear) {
                            return (
                              <div
                                key={cell.isoDate}
                                className="h-3 w-3 shrink-0"
                              />
                            )
                          }
                          const day = dayMap.get(cell.isoDate)
                          const total = day?.total ?? 0
                          const bucket = bucketFor(total)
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

                          const count = plural(total, { one: '# vot', few: '# voturi', other: '# de voturi' })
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
                                    backgroundColor:
                                      PARLIAMENT_HEATMAP_RAMP[bucket - 1],
                                  }}
                                />
                              </TooltipTrigger>
                              <TooltipContent className="rounded-none bg-parliament-ink text-white">
                                <p className="font-semibold">
                                  {formatActivityDate(cell.isoDate, locale)}
                                </p>
                                <p className="mb-1 text-[11px] text-white/80">
                                  {count}
                                </p>
                                {TOOLTIP_CHOICES.map((choice) => (
                                  <p
                                    key={choice}
                                    className="flex items-center gap-1.5 text-[11px]"
                                  >
                                    <span
                                      aria-hidden
                                      className="inline-block h-2 w-2 shrink-0"
                                      style={{
                                        backgroundColor:
                                          getVoteChoiceAccentColor(choice),
                                      }}
                                    />
                                    {memberChoiceLabel(choice)}:{' '}
                                    {choiceCount(day, choice)}
                                  </p>
                                ))}
                                {day.conflicting > 0 ? (
                                  <p className="text-[11px] text-parliament-highlight">
                                    {t`Conflicte în sursă: ${day.conflicting}`}
                                  </p>
                                ) : null}
                                {day.unknown > 0 ? (
                                  <p className="text-[11px] text-white/80">
                                    {t`Poziții neclare: ${day.unknown}`}
                                  </p>
                                ) : null}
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

        {/* lg+: year selector as a vertical column right of the grid. */}
        <div className="hidden lg:block">
          <YearSelector
            years={years}
            year={year}
            onSelectYear={onSelectYear}
            orientation="vertical"
          />
        </div>
      </div>
    </div>
  )
}
