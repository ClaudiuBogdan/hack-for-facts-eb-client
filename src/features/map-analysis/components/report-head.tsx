import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ChoiceSelect } from '@/components/ui/choice-select'
import type { ReportSeries } from '../model/input'

/**
 * The report's head: the series picker is the title („Cheltuieli ▾”), and the line under it carries the rest: period,
 * unit, how many places have data, then the source. In the editor the author's „Setări analiză” sits at its right.
 */

export interface ReportHeadProps {
  readonly series: ReportSeries
  /** Every series a reader may choose. */
  readonly options: readonly ReportSeries[]
  readonly onSeriesChange: (seriesId: string) => void
  /** „3.186 din 3.186 de UAT-uri au date”. */
  readonly coverage: string
  readonly sourceLabel: string
  readonly hasValueFilters: boolean
  readonly authorControls?: ReactNode
}

export function ReportHead({ series, options, onSeriesChange, coverage, sourceLabel, hasValueFilters, authorControls }: Readonly<ReportHeadProps>) {
  const label = series.label
  const meta = [series.period, series.unit, coverage].filter((part): part is string => Boolean(part))
  return (
    <header className="flex flex-wrap items-start gap-x-4 gap-y-2 pb-5">
      <div className="min-w-0 flex-1 basis-72">
        <h2 className="sr-only">{t`Analysis: ${label}`}</h2>
        <ChoiceSelect
          value={series.id}
          label={t`The series analysed`}
          onChange={onSeriesChange}
          groups={[{ options: options.map((entry) => ({ value: entry.id, label: entry.label })) }]}
          triggerClassName="-ml-2 h-10 w-auto max-w-full gap-2 border-transparent bg-transparent px-2 text-lg font-semibold shadow-none hover:bg-muted"
        />
        <p className="mt-0.5 text-sm text-muted-foreground" data-report-meta="">
          {meta.join(' · ')}
        </p>
        {sourceLabel ? <p className="text-sm text-muted-foreground">{sourceLabel}</p> : null}
        {hasValueFilters ? <p className="mt-1 text-sm text-muted-foreground">{t`The map's filters do not apply to the analysis.`}</p> : null}
      </div>
      {authorControls}
    </header>
  )
}
