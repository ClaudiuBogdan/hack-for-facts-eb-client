import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts'
import { SafeResponsiveContainer } from '@/components/charts/safe-responsive-container'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '../lib/group-colors'
import type { ChartSeries } from './vote-party-chart'

type VotePartyTooltipEntry = {
  readonly name?: string | number
  readonly value?: string | number
  readonly color?: string
}

type VotePartyTooltipProps = {
  readonly active?: boolean
  readonly label?: string
  readonly payload?: ReadonlyArray<VotePartyTooltipEntry>
}

const CHART_AXIS_COLOR = 'var(--parliament-muted)'
const CHART_GRID_COLOR = 'color-mix(in srgb, var(--parliament-border) 40%, transparent)'
const CHART_AXIS_LINE = 'var(--parliament-border)'

function buildYAxisTicks(maxValue: number): number[] {
  const step = 50
  const ceiling = Math.max(step, Math.ceil(maxValue / step) * step)
  const ticks: number[] = []
  for (let value = 0; value <= ceiling; value += step) {
    ticks.push(value)
  }
  return ticks
}

const VOTE_PARTY_TOOLTIP_STYLE = {
  borderRadius: 0,
  border: '2px solid var(--parliament-border-strong)',
  boxShadow: 'none',
  background: 'var(--parliament-card)',
  color: 'var(--parliament-frame-fg)',
  padding: '10px 14px',
} as const

function VotePartyChartTooltip({
  active,
  label,
  payload,
}: VotePartyTooltipProps) {
  if (!active || !payload?.length) return null

  const items = payload
    .filter((entry) => Number(entry.value ?? 0) > 0)
    .sort((a, b) => Number(b.value ?? 0) - Number(a.value ?? 0))

  return (
    <div className="min-w-[10.5rem]" style={VOTE_PARTY_TOOLTIP_STYLE}>
      <p className="mb-2.5 border-b border-parliament-border-strong pb-2 text-sm font-bold leading-tight">
        {label}
      </p>
      <ul className="space-y-2">
        {items.map((entry) => (
          <li
            key={String(entry.name ?? entry.value)}
            className="grid grid-cols-[0.625rem_1fr_auto] items-center gap-x-2.5"
          >
            <span
              className="h-2.5 w-2.5 shrink-0"
              style={{ backgroundColor: entry.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR }}
              aria-hidden
            />
            <span className="text-sm font-bold leading-none">
              {String(entry.name ?? '')}
            </span>
            <span className="text-sm font-bold tabular-nums leading-none">
              {entry.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

type VotePartyLegendEntry = {
  readonly value?: string
  readonly color?: string
}

function VotePartyChartLegend({
  payload,
}: {
  readonly payload?: ReadonlyArray<VotePartyLegendEntry>
}) {
  if (!payload?.length) return null

  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-5">
      {payload.map((entry) => (
        <li
          key={entry.value}
          className="flex items-center gap-2 text-sm leading-none text-parliament-muted"
        >
          <span
            className="h-3 w-3 shrink-0"
            style={{ backgroundColor: entry.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR }}
            aria-hidden
          />
          <span>{entry.value}</span>
        </li>
      ))}
    </ul>
  )
}

type Props = {
  readonly rows: ReadonlyArray<Record<string, string | number>>
  readonly series: ReadonlyArray<ChartSeries>
  /** The larger of the two totals: the axis goes to the next fifty above it. */
  readonly largest: number
}

/** The bars of `VotePartyChart`, with the plotting library: loaded in the browser when the chart is drawn. */
export function VotePartyPlot({ rows, series, largest }: Props) {
  const yTicks = buildYAxisTicks(largest)
  return (
    <SafeResponsiveContainer width="100%" height="100%" minHeight={320}>
      <BarChart
        data={[...rows]}
        margin={{ top: 8, right: 24, left: 4, bottom: 4 }}
        barCategoryGap="10%"
        barGap={0}
      >
        <CartesianGrid
          stroke={CHART_GRID_COLOR}
          vertical={false}
          strokeWidth={1}
        />
        <XAxis
          dataKey="label"
          tick={{ fill: CHART_AXIS_COLOR, fontSize: 14, fontWeight: 400 }}
          axisLine={{ stroke: CHART_AXIS_LINE }}
          tickLine={false}
          dy={8}
        />
        <YAxis
          tick={{ fill: CHART_AXIS_COLOR, fontSize: 14, fontWeight: 400 }}
          axisLine={{ stroke: CHART_AXIS_LINE }}
          tickLine={false}
          allowDecimals={false}
          ticks={yTicks}
          domain={[0, yTicks[yTicks.length - 1] ?? largest]}
          width={36}
        />
        <Tooltip
          cursor={{ fill: 'color-mix(in srgb, var(--parliament-fg) 3%, transparent)' }}
          wrapperStyle={{ zIndex: 20, outline: 'none' }}
          contentStyle={{
            padding: 0,
            margin: 0,
            border: 'none',
            background: 'transparent',
            boxShadow: 'none',
          }}
          content={(props) => (
            <VotePartyChartTooltip
              active={props.active}
              label={
                typeof props.label === 'string' ? props.label : undefined
              }
              payload={
                props.payload as
                  | ReadonlyArray<VotePartyTooltipEntry>
                  | undefined
              }
            />
          )}
        />
        <Legend
          content={(props) => (
            <VotePartyChartLegend
              payload={
                props.payload as
                  | ReadonlyArray<VotePartyLegendEntry>
                  | undefined
              }
            />
          )}
        />
        {series.map((item) => (
          <Bar
            key={item.id}
            dataKey={item.id}
            name={item.name}
            stackId="stack"
            fill={item.color}
            maxBarSize={360}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </SafeResponsiveContainer>
  )
}
