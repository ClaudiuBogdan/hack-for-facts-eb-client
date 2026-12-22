import { useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { DIRECTION_YEARS } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/national-findings'
import { NationalFigure } from './national'
import { number, value } from './national-values'

const records = DIRECTION_YEARS.map((year) => ({
  year,
  toRural: value(`POP311A.${year}.toRural`),
  toUrban: value(`POP311A.${year}.toUrban`),
}))
const last = records.length - 1
const step = 50_000
const peak = Math.max(...records.flatMap((r) => [r.toRural, r.toUrban]))
const ticks = Array.from({ length: Math.ceil(peak / step) + 1 }, (_, i) => i * step)
const maximum = (ticks.length - 1) * step
const left = (i: number) => (i * 100) / last
const top = (n: number) => 100 - (n * 100) / maximum
const points = (key: 'toRural' | 'toUrban') => records.map((r, i) => `${left(i)},${top(r[key])}`)
const rural = points('toRural')
const urban = points('toUrban')
const band = [...rural, ...[...urban].reverse()].join(' ')
const claimIds = ['POP311A.total', ...DIRECTION_YEARS.flatMap((year) => [`POP311A.${year}.toRural`, `POP311A.${year}.toUrban`])]
const total = number(value('POP311A.total'))

function DirectionsPlot() {
  const { t } = useLingui()
  const [index, setIndex] = useState(last)
  const record = records[index]
  if (!record) throw new Error('Missing annual changes of registered address')
  const labels = [
    { label: t`Din orașe în comune`, ink: 'text-choropleth-5', count: record.toRural, points: rural },
    { label: t`Din comune în orașe`, ink: 'text-muted-foreground', count: record.toUrban, points: urban },
  ]
  const year = String(record.year)
  const toRural = number(record.toRural)
  const toUrban = number(record.toUrban)
  const difference = number(record.toRural - record.toUrban)
  return (
    <div className="max-w-4xl px-1">
      <div aria-hidden="true" className="grid grid-cols-2 items-end gap-3 @xl/figure:grid-cols-[1fr_auto_1fr]">
        {labels.map(({ label, ink, count }, i) => (
          <div className={`${ink} ${i ? 'text-right @xl/figure:col-start-3' : ''}`} key={label}>
            <p className="text-sm font-semibold text-balance @sm/figure:text-base @xl/figure:text-lg">{label}</p>
            <p className="mt-1 text-3xl leading-none font-semibold tracking-tight tabular-nums @sm/figure:text-4xl @xl/figure:text-5xl">
              {number(count)}
            </p>
          </div>
        ))}
        <p className="col-span-full row-start-1 text-sm text-muted-foreground @xl/figure:col-span-1 @xl/figure:col-start-2 @xl/figure:pb-1 @xl/figure:text-center">
          <strong className="text-lg text-foreground tabular-nums">{year}</strong> · <Trans>diferență de {difference}</Trans>
        </p>
      </div>
      <div className="relative focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-4 mt-8 mr-4 mb-14 ml-16 h-44 @sm/figure:h-56 @xl/figure:ml-20 @xl/figure:h-72">
        <div aria-hidden="true" className="absolute inset-0">
          {ticks.map((tick) => (
            <div key={tick} className="absolute inset-x-0 border-t" style={{ top: `${top(tick)}%` }}>
              <span className="absolute right-full mr-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums">
                {number(tick)}
              </span>
            </div>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute size-full overflow-visible">
            <polygon points={band} className="fill-choropleth-3/15" />
            {labels.map((line) => (
              <polyline
                key={line.label}
                points={line.points.join(' ')}
                className={line.ink}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <span className="absolute inset-y-0 border-l border-foreground/50" style={{ left: `${left(index)}%` }} />
          {labels.map(({ label, ink, count }) => (
            <span
              key={label}
              className={`absolute size-3 -translate-1/2 rounded-full bg-current ring-2 ring-background ${ink}`}
              style={{ left: `${left(index)}%`, top: `${top(count)}%` }}
            />
          ))}
          {records.map((r, i) => (
            <span
              key={r.year}
              className={`absolute top-full mt-2 -translate-x-1/2 text-xs text-muted-foreground tabular-nums ${[0, 4, 9, last].includes(i) ? '' : 'hidden @4xl/figure:block'}`}
              style={{ left: `${left(i)}%` }}
            >
              {r.year}
            </span>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          aria-label={t`Anul schimbărilor de domiciliu`}
          aria-valuetext={t`${year}, spre comune ${toRural}, spre orașe ${toUrban}, diferență de ${difference}`}
          className="absolute inset-0 size-full cursor-crosshair touch-pan-y opacity-0"
          onChange={(event) => setIndex(event.currentTarget.valueAsNumber)}
          onPointerMove={(event) => {
            if (event.pointerType !== 'mouse') return
            const box = event.currentTarget.getBoundingClientRect()
            setIndex(Math.max(0, Math.min(last, Math.round(((event.clientX - box.left) * last) / box.width))))
          }}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        <Trans>Alege anul pe grafic sau cu săgețile de pe tastatură.</Trans>
      </p>
    </div>
  )
}

export function Moves() {
  const { t } = useLingui()
  return (
    <NationalFigure
      interactive
      title={t`În ce direcție își schimbă oamenii domiciliul?`}
      intro={
        <Trans>
          În fiecare an din 2011 până în 2025, au fost mai multe schimbări de domiciliu din orașe spre comune decât invers.
        </Trans>
      }
      claims={claimIds}
      note={
        <Trans>
          În 2025, din cele {total} de schimbări de domiciliu, graficul le arată doar pe cele între urban și rural. Sunt incluse
          și comunele departe de orașe. Nu știm câte mutări au fost dintr-un oraș în propriile împrejurimi.
        </Trans>
      }
      table={{
        caption: t`Schimbări de domiciliu în România`,
        columns: [t`An`, t`Din orașe în comune`, t`Din comune în orașe`],
        rows: records.map((r) => [String(r.year), number(r.toRural), number(r.toUrban)]),
      }}
    >
      <DirectionsPlot />
    </NationalFigure>
  )
}
