import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import type { Filters, Loaded } from '../series'
import { axisName, codeName } from './codes'
import { Dimensions, PlaceField } from './dimensions'
import { yearSpan, type YearRange } from './periods'
import { RangeControl } from './periods-controls'
import { GEO } from './read'
import { RegionPicker } from './region-picker'
import { isRegional } from './regions'

interface SeriesFiltersProps {
  readonly dataset: Loaded
  /** The codes shown. Empty until the first series is known. */
  readonly selection: Filters
  readonly range: YearRange
  readonly period: string | undefined
  /** The page chose the series, not the reader. */
  readonly isAutomatic: boolean
  readonly onSelect: (axis: string, code: string) => void
  readonly onRange: (range: YearRange) => void
}

/** The place stays in view. The other choices are read in one line and changed in a panel that opens under it. */
export function SeriesFilters({
  dataset,
  selection,
  range,
  period,
  isAutomatic,
  onSelect,
  onRange,
}: SeriesFiltersProps) {
  const { i18n } = useLingui()
  const span = yearSpan(dataset)
  const others = dataset.axes.filter(({ axis }) => axis !== GEO)
  const hasFilters = others.length > 0 || (span !== null && span.first !== span.last)

  const chosen = others.flatMap(({ axis, count }) => {
    const code = selection[axis]
    if (count <= 1 || code === undefined) return []
    return [`${axisName(axis, i18n.locale) ?? axis}: ${codeName(axis, code, i18n.locale) ?? code}`]
  })
  // Said only when some of the years are left out.
  const from = range.from ?? span?.first
  const to = range.to ?? span?.last
  const isPartial = span !== null && (from !== span.first || to !== span.last)
  const summary = [...chosen, ...(isPartial ? [`${from}–${to}`] : [])].join(' · ')

  return (
    <Collapsible>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          {isRegional(dataset) ? (
            <RegionPicker dataset={dataset} period={period} selection={selection} onSelect={onSelect} />
          ) : (
            <PlaceField dataset={dataset} selection={selection} onSelect={onSelect} />
          )}
        </div>
        {hasFilters ? (
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="group h-11 gap-1.5 rounded-none border-foreground/25 px-3 font-normal shadow-none @3xl/comparison:h-10"
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              <Trans>Filtre</Trans>
              <ChevronDown
                className="size-3.5 text-muted-foreground group-data-[state=open]:rotate-180"
                aria-hidden="true"
              />
            </Button>
          </CollapsibleTrigger>
        ) : null}
      </div>

      {summary !== '' || isAutomatic ? (
        <p className="mt-1 text-xs leading-5 text-pretty text-muted-foreground wrap-break-word">
          {summary}
          {summary !== '' && isAutomatic ? ' · ' : null}
          {isAutomatic ? <Trans>Serie aleasă automat</Trans> : null}
        </p>
      ) : null}

      <CollapsibleContent>
        <div className="mt-3 space-y-3 border-y py-4">
          <Dimensions dataset={dataset} selection={selection} onSelect={onSelect} />
          <RangeControl dataset={dataset} range={range} onRange={onRange} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
