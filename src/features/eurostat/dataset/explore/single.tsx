import { Trans } from '@lingui/react/macro'
import { useLingui } from '@lingui/react'
import { flagLabel } from '@/features/eurostat/explorer/labels'
import { cn } from '@/lib/utils'
import type { Point } from '../series'
import { formatDecimal } from './numbers'
import { formatPeriod } from './periods'

interface SingleAnswerProps {
  /** Undefined when the dataset has no geography. */
  readonly place: string | undefined
  /** The region's own control, just above, already names it. */
  readonly isPlaceNamed: boolean
  readonly point: Point
  readonly unit: string
}

/** One place and its value, laid out as the two figures of a comparison. */
export function SingleAnswer({ place, isPlaceNamed, point, unit }: SingleAnswerProps) {
  const { i18n } = useLingui()
  return (
    <div
      aria-live="polite"
      className="mt-2 @3xl/comparison:mt-3 @3xl/comparison:flex @3xl/comparison:items-end @3xl/comparison:gap-x-8"
    >
      <div className="min-w-0 text-primary">
        {place === undefined ? null : (
          <p className={cn('text-sm leading-5 font-semibold wrap-break-word', isPlaceNamed && 'sr-only')}>{place}</p>
        )}
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 tabular-nums">
          {point.value === null ? (
            <span className="text-lg leading-9 font-medium text-muted-foreground">
              <Trans>Fără valoare</Trans>
            </span>
          ) : (
            <span className="text-3xl leading-9 font-bold tracking-tight break-all @3xl/comparison:text-4xl @3xl/comparison:leading-10">
              {formatDecimal(i18n, point.value)}
            </span>
          )}
          {point.flag ? <span className="text-xs text-muted-foreground">{flagLabel(point.flag)}</span> : null}
        </p>
      </div>
      <p className="mt-1.5 min-w-0 text-xs leading-5 text-muted-foreground tabular-nums wrap-break-word @3xl/comparison:mt-0 @3xl/comparison:mb-1 @3xl/comparison:border-l @3xl/comparison:pl-8 @3xl/comparison:text-sm">
        <span className="font-semibold text-foreground">{formatPeriod(i18n, point.period)}</span>
        {unit ? ` · ${unit}` : null}
      </p>
    </div>
  )
}
