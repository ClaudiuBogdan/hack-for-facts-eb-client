import { captions } from '../edition/captions'
import { Trans, useLingui } from '@lingui/react/macro'
import { NationalFigure } from './national'
import { figureNumber, number, changeCell, signed, trend, value } from './national-values'
import { useBarReveal } from './use-bar-reveal'

const natural = value('D05.natural')
const net = value('D05.net')
const change = value('D05.change')
const extent = Math.max(Math.abs(natural), Math.abs(net))
const start = number(value('D07.2025.total'))
const end = number(value('D07.2026.total'))
const births = number(value('D05.births'))
const deaths = number(value('D05.deaths'))
const arrivals = number(value('D05.arrivals'))
const departures = number(value('D05.departures'))

export function PopulationBalance() {
  const { t } = useLingui()
  const plot = useBarReveal()
  const rows = [
    { label: t`Spor natural`, detail: t`${births} de nașteri și ${deaths} decese`, delta: natural, ink: 'text-foreground' },
    {
      label: t`Migrație internațională`,
      detail: t`${arrivals} de sosiri și ${departures} de plecări`,
      delta: net,
      ink: 'text-choropleth-5',
    },
  ]
  const result = t`Schimbarea populației rezidente`
  return (
    <NationalFigure
      title={captions.d05.title}
      intro={
        <Trans>
          Populația rezidentă a României a scăzut de la <strong>{start}</strong> de persoane la 1 ianuarie 2025 la{' '}
          <strong>{end}</strong> de persoane la 1 ianuarie 2026.
        </Trans>
      }
      claims={[
        'D05.births',
        'D05.deaths',
        'D05.arrivals',
        'D05.departures',
        'D05.natural',
        'D05.net',
        'D05.change',
        'D07.2025.total',
        'D07.2026.total',
      ]}
      note={captions.d05.note}
      table={{
        caption: t`Bilanțul populației în 2025`,
        columns: [t`Componentă`, t`Calcul`, t`Sold, persoane`],
        rows: [...rows.map((r) => [r.label, r.detail, changeCell(r.delta)]), [result, t`Suma celor două solduri`, changeCell(change)]],
      }}
    >
      <div ref={plot} className="grid max-w-4xl grid-cols-2">
        {rows.map((r) => (
          <div key={r.label} data-trend={trend(r.delta)} className={`row-span-4 grid grid-rows-subgrid ${r.ink} ${r.delta < 0 ? 'text-left' : 'text-right'}`}>
            <p className="mb-2 self-end text-base leading-tight font-medium text-balance @xl/figure:text-xl">{r.label}</p>
            <p className="text-[clamp(1.5rem,9.5cqi,3.75rem)] leading-none font-semibold tracking-tight tabular-nums">
              {signed(r.delta)}
            </p>
            <div
              className={`my-3 flex h-5 @xl/figure:h-8 ${r.delta < 0 ? 'justify-end border-r border-background' : 'border-l border-background'}`}
            >
              <div
                data-bar
                className={`h-full bg-current ${r.delta < 0 ? 'origin-right' : 'origin-left'}`}
                style={{ width: `${(Math.abs(r.delta) / extent) * 100}%` }}
              />
            </div>
            <p className="text-sm text-balance text-muted-foreground tabular-nums @xl/figure:text-base">{r.detail}</p>
          </div>
        ))}
        <div className="col-span-full mt-6 flex items-center justify-between gap-4 border-t border-foreground pt-5">
          <span className="font-semibold leading-tight text-balance @xl/figure:text-xl">{result}</span>
          <strong data-trend={trend(change)} className={figureNumber}>{signed(change)}</strong>
        </div>
      </div>
    </NationalFigure>
  )
}
