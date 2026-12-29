import { Trans } from '@lingui/react/macro'
import type { MetricId } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { HOME } from '../chart/math'
import { previewOf } from '../chart/preview'
import { countryName, flagLabel, flaggedYearsText, formatValue, metricGroups, type Metric } from '../labels'
import { Sparkline } from '../chart/sparkline'
import { Whole } from './whole'

type Props = {
  readonly current: MetricId
  readonly peer: string
  readonly onSelect: (id: MetricId) => void
}

/** Every indicator with its own answer, so the reader picks by what the data says and not by a name in a menu. */
export function Indicators({ current, peer, onSelect }: Props) {
  const peerName = countryName(peer)
  return (
    <section aria-labelledby="eurostat-indicators" className="mt-10 border-t pt-6">
      <h2 id="eurostat-indicators" className="text-2xl font-bold tracking-tight">
        <Trans>
          România și <Whole>{peerName}</Whole> pe domenii
        </Trans>
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        <Trans>Fiecare indicator arată ultimul an comun din datele salvate.</Trans>
      </p>
      <div className="mt-6 grid gap-x-10 gap-y-8 @3xl/comparison:grid-cols-2 @5xl/comparison:grid-cols-3">
        {metricGroups().map((group) => (
          <div key={group.label}>
            <h3 className="border-b pb-2 text-sm font-semibold">{group.label}</h3>
            <ul>
              {group.metrics.map((metric) => (
                <li key={metric.id} className="border-b">
                  <Indicator metric={metric} peer={peer} active={metric.id === current} onSelect={onSelect} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

type IndicatorProps = {
  readonly metric: Metric
  readonly peer: string
  readonly active: boolean
  readonly onSelect: (id: MetricId) => void
}

function Indicator({ metric, peer, active, onSelect }: IndicatorProps) {
  const preview = previewOf(metric.id, peer)
  if (!preview) return null
  const { year, caveats } = preview
  const breaks = flaggedYearsText(caveats.breaks)
  const definitions = flaggedYearsText(caveats.definitions)
  const value = (geo: string) => {
    const point = geo === HOME ? preview.home : preview.peer
    return (
      <>
        {formatValue(point.value, metric.id)}
        {point.flag && point.value !== null ? (
          <sup className="ml-0.5" title={flagLabel(point.flag)}>
            {point.flag}
          </sup>
        ) : null}
      </>
    )
  }
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      onClick={() => onSelect(metric.id)}
      className="group grid w-full grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="min-w-0">
        <span
          className={cn(
            'block text-sm font-medium group-hover:text-primary group-hover:underline group-hover:underline-offset-4',
            active && 'font-semibold text-primary'
          )}
        >
          {metric.title}
        </span>
        <span className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm tabular-nums">
          <span className="font-semibold text-primary">
            <span className="sr-only">{countryName(HOME)} </span>
            {value(HOME)}
          </span>
          <Whole>
            {countryName(peer)} {value(peer)}
          </Whole>
        </span>
        <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
          <Whole>{metric.unit}</Whole>, {year}
        </span>
        {breaks ? (
          <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
            <Trans>Ruptură de serie · {breaks}</Trans>
          </span>
        ) : null}
        {definitions ? (
          <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
            <Trans>Definiție diferită · {definitions}</Trans>
          </span>
        ) : null}
      </span>
      <Sparkline preview={preview} className="h-8 w-20" />
    </button>
  )
}
