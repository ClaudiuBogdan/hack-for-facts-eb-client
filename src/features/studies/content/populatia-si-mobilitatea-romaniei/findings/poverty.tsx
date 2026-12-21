import { Trans, useLingui } from '@lingui/react/macro'
import { NationalFigure } from './national'
import { figureNumber, value } from './national-values'

const format = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const dense = value('SILC.DEG1')
const towns = value('SILC.DEG2')
const rural = value('SILC.DEG3')
const gap = format.format(rural - dense)
const percent = (n: number) => `${format.format(n)}%`

export function PovertyRisk() {
  const { t } = useLingui()
  const rows = [
    { label: t`Zone urbane dense`, rate: dense },
    { label: t`Orașe mici și suburbii`, rate: towns },
    { label: t`Zone rurale`, rate: rural },
  ]
  return (
    <NationalFigure
      title={t`În zonele rurale, aproape patru din zece persoane erau în risc de sărăcie sau excluziune socială.`}
      intro={
        <Trans>
          În 2025, în gospodăriile private din România, rata din zonele rurale o depășea pe cea din zonele urbane dense cu{' '}
          <strong>{gap} puncte procentuale</strong>.
        </Trans>
      }
      claims={['SILC.DEG1', 'SILC.DEG2', 'SILC.DEG3']}
      note={t`Estimări pentru fiecare grad de urbanizare definit de Eurostat după densitate și populație. Nu putem atribui rata rurală unei anumite comune.`}
      table={{
        caption: t`Risc de sărăcie sau excluziune socială, România, 2025`,
        columns: [t`Zonă`, t`Pondere`],
        rows: rows.map((r) => [r.label, percent(r.rate)]),
      }}
    >
      <div className="max-w-4xl">
        {rows.map((r) => (
          <div
            key={r.label}
            className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 pb-5 @2xl/figure:grid-cols-[13rem_1fr_12rem] @2xl/figure:gap-x-6 @2xl/figure:pb-8"
          >
            <p className="font-medium leading-tight text-balance @xl/figure:text-lg">{r.label}</p>
            <div className="relative col-span-full row-start-2 h-3 @2xl/figure:col-span-1 @2xl/figure:col-start-2 @2xl/figure:row-start-1">
              <div className="absolute inset-x-0 top-1/2 border-t border-border" />
              <div className="absolute top-1/2 h-1 -translate-y-1/2 bg-choropleth-3" style={{ width: `${r.rate * 2}%` }}>
                <span className="absolute top-1/2 right-0 size-4 translate-x-1/2 -translate-y-1/2 rounded-full bg-choropleth-5 ring-2 ring-background @xl/figure:size-5" />
              </div>
            </div>
            <span className={`${figureNumber} text-right text-choropleth-5`}>{percent(r.rate)}</span>
          </div>
        ))}
        <div className="relative h-5 text-xs text-muted-foreground tabular-nums @2xl/figure:mr-[13.5rem] @2xl/figure:ml-[14.5rem]">
          {[0, 10, 20, 30, 40, 50].map((n) => (
            <span
              key={n}
              className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
              style={{ left: `${n * 2}%` }}
            >
              {n}%
            </span>
          ))}
        </div>
      </div>
    </NationalFigure>
  )
}
