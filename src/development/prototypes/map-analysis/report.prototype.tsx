import type { PrototypeDefinition } from '@/development/harness/entry'
import { ReportVariant } from './report.shell'

/**
 * The map's „Analiză” view as a report (approach A of `analytics-report-design.md`, 8 Dec 2026), on the published TEST
 * map (`73dyMJXG1FLg`), read through the public read and values queries the map viewer page uses. Served data only.
 *
 * A head line and four sections: Distribuție, Valori neobișnuite, Grupuri, Relații. `RATIONALE.md` has the design
 * choices, the chart technique per chart and the statistics rules.
 *
 * - `&mode=public` (default) the report inside the public page's Analysis view; `&mode=editor` beside a sketch of the
 *   editor's panel, with the author's „Setări analiză”.
 * - `&aSeries=expenses` the report's series (also `population-2021`, `expenses-metro`; the default is the map's active
 *   series, the grouped one with four values). `&aVs=` the „față de” series. `&aScale=lin|log` the scale.
 * - `&alt=1` the strip plot as a box with fences, in place of the design's dot per UAT.
 *
 * Judge it alone and full width: `?v=report`.
 */

export const prototype = {
  title: 'Map analysis — report',
  variants: {
    report: {
      title: 'Report · four sections',
      component: ReportVariant,
      note: '&mode=public|editor · &aSeries=expenses|population-2021|expenses-metro · &aVs= · &aScale=lin|log · &alt=1 box strip',
    },
  },
  compare: ['report'],
} satisfies PrototypeDefinition
