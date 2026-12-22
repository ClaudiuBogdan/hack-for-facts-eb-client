import { useState } from 'react'
import { HistogramChart } from '@/features/map-analysis/components/histogram'
import { useElementWidth } from '@/features/map-analysis/components/use-element-width'
import { axisOver } from '@/features/map-analysis/stats/scale'
import { number } from '../../findings/national-values'
import { captions } from '../captions'
import { Choice, Plate } from './plate'
import { populationBins, populationSummary as summary } from './population-bins'

const scales = [populationBins('log'), populationBins('linear')]
const copy = captions.distributie
const intro = copy.intro.replace('{median}', number(summary.median)).replace('{mean}', number(Math.round(summary.mean)))
const stats = [
  ['Minim', summary.min],
  ['Q1', summary.q1],
  ['Mediană', summary.median],
  ['Q3', summary.q3],
  ['Maxim', summary.max],
] as const

export function Distribution() {
  const [scale, setScale] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [measure, width] = useElementWidth<HTMLDivElement>()
  const { histogram, intervals } = scales[scale]
  const { bins } = histogram
  const axis = axisOver(histogram.scale, bins[0].x0, bins[bins.length - 1].x1, width < 500 ? 4 : 7)
  const rows = intervals.map(({ from, to, count, residents }) => [
    number(from) + '–' + number(to), number(count), number(residents),
  ])
  const row = selected === null ? null : rows[selected]

  return (
    <Plate title={copy.title} intro={intro} note={copy.note} sources={['R21']}
      columns={['Locuitori pe UAT', 'UAT-uri', 'Rezidenți']} rows={rows}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-medium">Locuitori pe UAT</span>
        <Choice label="Scara populației" options={['Logaritmică', 'Liniară']} active={scale}
          set={(index) => { setScale(index); setSelected(null) }} />
      </div>
      <div ref={measure}>
        {width > 0 && (
          <HistogramChart histogram={histogram} axis={axis} summary={summary} unit="loc." kind="uat"
            width={width} band={{ kind: 'none' }} selected={selected} onSelect={setSelected} formatAxis={number} />
        )}
      </div>
      <div role="status" className="my-3 min-h-6 text-sm tabular-nums text-muted-foreground">
        {row ? (
          <strong className="font-medium text-foreground">{row[0]} locuitori · UAT-uri: {row[1]} · Rezidenți: {row[2]}</strong>
        ) : 'Alege o bară pentru a vedea câți oameni locuiau în acele comunități.'}
      </div>
      <dl className="flex flex-wrap justify-between gap-x-3 gap-y-2 border-t border-border pt-3">
        {stats.map(([label, count]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums sm:text-base">{number(count)}</dd>
          </div>
        ))}
      </dl>
    </Plate>
  )
}
