import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import type { Filters, Loaded } from '../series'
import { axisName, codeName } from './codes'
import { Dimensions, PlaceField, TOOL } from './dimensions'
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
  /** The result under the filters names its place and its unit. Without one, both are read here. */
  readonly hasResult: boolean
  readonly onSelect: (axis: string, code: string) => void
  readonly onRange: (range: YearRange) => void
}

/** The place and the other choices, each behind one button. What is chosen is read in the line beside them. */
export function SeriesFilters({ dataset, selection, range, period, hasResult, onSelect, onRange }: SeriesFiltersProps) {
  const { i18n } = useLingui()
  const span = yearSpan(dataset)
  const regional = isRegional(dataset)
  const others = dataset.axes.filter(({ axis }) => axis !== GEO)
  const hasFilters = others.length > 0 || (span !== null && span.first !== span.last)
  const hasPlaces = dataset.axes.some(({ axis, count }) => axis === GEO && count > 1)

  // The region's own control always names it.
  const shownBelow = (axis: string) => (axis === GEO ? hasResult || regional : axis === 'unit' && hasResult)
  const chosen = dataset.axes.flatMap(({ axis, count }) => {
    const code = selection[axis]
    if (count <= 1 || code === undefined || shownBelow(axis)) return []
    return [`${axisName(axis, i18n.locale) ?? axis}: ${codeName(axis, code, i18n.locale) ?? code}`]
  })
  // Said only when some of the years are left out.
  const from = range.from ?? span?.first
  const to = range.to ?? span?.last
  const isPartial = span !== null && (from !== span.first || to !== span.last)
  const summary = [...chosen, ...(isPartial ? [`${from}–${to}`] : [])].join(' · ')

  if (!hasFilters && !hasPlaces) return null
  return (
    <Collapsible className="mt-2 @3xl/comparison:mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {regional ? (
            <RegionPicker dataset={dataset} period={period} selection={selection} onSelect={onSelect} />
          ) : (
            <PlaceField dataset={dataset} selection={selection} onSelect={onSelect} />
          )}
          {hasFilters ? (
            <CollapsibleTrigger asChild>
              <Button type="button" variant="outline" className={TOOL}>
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
        {summary === '' ? null : (
          <p className="min-w-0 flex-1 basis-64 text-xs leading-5 text-pretty text-muted-foreground wrap-break-word">
            {summary}
          </p>
        )}
      </div>

      <CollapsibleContent>
        <div className="mt-3 space-y-3 border-y py-4">
          <Dimensions dataset={dataset} selection={selection} onSelect={onSelect} />
          <RangeControl dataset={dataset} range={range} onRange={onRange} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
