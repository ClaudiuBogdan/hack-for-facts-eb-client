import type { ReactNode } from 'react'
import { AreaChart, BarChart3, BarChartHorizontal, LayoutGrid, LineChart, PieChart, Waypoints } from 'lucide-react'
import { t } from '@lingui/core/macro'
import type { Chart } from '@/schemas/charts'
import type { ChartType } from '@/schemas/constants'
import { ChoiceSelect, type ChoiceGroup } from '@/components/ui/choice-select'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { useChartStore } from '../hooks/useChartStore'

type ChartStore = ReturnType<typeof useChartStore>

const ICON = 'size-4 shrink-0 text-muted-foreground'

function typeIcon(type: ChartType): ReactNode {
  switch (type) {
    case 'line':
      return <LineChart className={ICON} aria-hidden="true" />
    case 'area':
      return <AreaChart className={ICON} aria-hidden="true" />
    case 'bar-aggr':
      return <BarChartHorizontal className={ICON} aria-hidden="true" />
    case 'pie-aggr':
      return <PieChart className={ICON} aria-hidden="true" />
    case 'treemap-aggr':
      return <LayoutGrid className={ICON} aria-hidden="true" />
    case 'sankey-aggr':
      return <Waypoints className={ICON} aria-hidden="true" />
    default:
      return <BarChart3 className={ICON} aria-hidden="true" />
  }
}

/**
 * The chart's type, in the two families a reader has to tell apart: a value per period, or one total per series.
 */
export function ChartTypeSelect({ store, className }: { readonly store: ChartStore; readonly className?: string }) {
  const { chart, updateChart } = store
  const overTime = t`O valoare pe perioadă`
  const totals = t`Un total pe serie`
  const groups: readonly ChoiceGroup[] = [
    {
      label: overTime,
      options: [
        { value: 'line', label: t`Linie` },
        { value: 'bar', label: t`Bare` },
        { value: 'area', label: t`Arie` },
      ],
    },
    {
      label: totals,
      options: [
        { value: 'bar-aggr', label: t`Bare, total` },
        { value: 'pie-aggr', label: t`Disc, total` },
        { value: 'treemap-aggr', label: t`Treemap, total` },
        { value: 'sankey-aggr', label: t`Sankey, total` },
      ],
    },
  ]
  const chosen = groups.flatMap((group) => group.options).find((option) => option.value === chart.config.chartType)

  return (
    <ChoiceSelect
      value={chart.config.chartType}
      groups={groups}
      label={t`Chart Type`}
      triggerClassName={className}
      onChange={(value) => updateChart({ config: { ...chart.config, chartType: value as ChartType } })}
    >
      {/* The trigger clamps its own span to one line; the icon and the name sit in a row inside it. */}
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          {typeIcon(chart.config.chartType)}
          <span className="truncate">{chosen?.label ?? chart.config.chartType}</span>
        </span>
      </span>
    </ChoiceSelect>
  )
}

type SwitchKey = 'showDataLabels' | 'showLegend' | 'showRelativeValues' | 'showTooltip' | 'showAnnotations' | 'editAnnotations' | 'showDiffControl'

/** What the plot shows, and the two switches that belong to the annotations. */
const GROUPS: Record<'plot' | 'annotations', readonly SwitchKey[]> = {
  plot: ['showDataLabels', 'showLegend', 'showRelativeValues', 'showTooltip', 'showDiffControl'],
  annotations: ['showAnnotations', 'editAnnotations'],
}

/** The things the chart can show or allow, each one switch, in the group that sits where it applies. */
export function DisplaySwitches({
  store,
  group,
  inline = false,
  className,
}: {
  readonly store: ChartStore
  readonly group: 'plot' | 'annotations'
  /** In a row, with short names (the full ones stay as each switch's title): for a section's head. */
  readonly inline?: boolean
  readonly className?: string
}) {
  const { chart, updateChart } = store
  const set = (key: SwitchKey, checked: boolean) => updateChart({ config: { ...chart.config, [key]: checked } as Chart['config'] })
  const short: Partial<Record<SwitchKey, string>> = { showAnnotations: t`Pe grafic`, editAnnotations: t`Mutare cu mouse-ul` }
  const switches: readonly { readonly key: SwitchKey; readonly id: string; readonly label: string }[] = [
    { key: 'showDataLabels', id: 'show-data-labels', label: t`Data Labels` },
    { key: 'showLegend', id: 'show-legend', label: t`Legend` },
    { key: 'showRelativeValues', id: 'show-relative-values', label: t`Relative Values` },
    { key: 'showTooltip', id: 'show-tooltip', label: t`Valori la trecerea cu mouse-ul` },
    { key: 'showAnnotations', id: 'show-annotations', label: t`Afișează-le pe grafic` },
    { key: 'editAnnotations', id: 'edit-annotations', label: t`Mută-le cu mouse-ul pe grafic` },
    { key: 'showDiffControl', id: 'enable-diff-control', label: t`Diferența dintre două perioade` },
  ]
  if (inline) {
    return (
      <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1', className)}>
        {switches
          .filter((item) => GROUPS[group].includes(item.key))
          .map((item) => (
            <li key={item.key} className="flex items-center gap-2" title={item.label}>
              <Label htmlFor={item.id} className="cursor-pointer text-xs font-normal text-muted-foreground">
                {short[item.key] ?? item.label}
              </Label>
              <Switch id={item.id} checked={Boolean(chart.config[item.key])} onCheckedChange={(checked) => set(item.key, checked)} />
            </li>
          ))}
      </ul>
    )
  }
  return (
    <ul className={cn('grid gap-x-6', className)}>
      {switches
        .filter((item) => GROUPS[group].includes(item.key))
        .map((item) => (
          <li key={item.key} className="flex min-h-9 items-center justify-between gap-3">
            <Label htmlFor={item.id} className="cursor-pointer text-sm font-normal leading-snug">
              {item.label}
            </Label>
            <Switch id={item.id} checked={Boolean(chart.config[item.key])} onCheckedChange={(checked) => set(item.key, checked)} />
          </li>
        ))}
    </ul>
  )
}
