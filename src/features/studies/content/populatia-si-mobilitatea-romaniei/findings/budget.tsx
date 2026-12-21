import { captions } from '../edition/captions'
import { Trans, useLingui } from '@lingui/react/macro'
import { NationalFigure } from './national'
import { figureNumber, number, value } from './national-values'

const total = number(value('D20.total'))
const doubled = value('D20.double')
const operations = value('D20.operating')
const development = value('D20.development')

export function CommuneBudgets() {
  const { t } = useLingui()
  const labels = [t`Plăți totale cel puțin duble`, t`Plăți de funcționare cel puțin duble`] as const
  return (
    <NationalFigure
      title={captions.budget.title}
      intro={
        <Trans>
          În <strong>niciuna dintre cele {total} de comune</strong>. În schimb, în {doubled} de comune, plățile totale din 2025 au
          fost cel puțin duble față de 2024.
        </Trans>
      }
      claims={['D20.total', 'D20.double', 'D20.operating', 'D20.development']}
      note={captions.budget.note}
      table={{
        caption: t`Plăți cel puțin duble în 2025 față de 2024`,
        columns: [t`Criteriu`, t`Comune`, t`Din`],
        rows: [
          [labels[0], String(doubled), total],
          [labels[1], String(operations), total],
          [t`Dezvoltarea explică peste 80% din creștere`, String(development), String(doubled)],
        ],
      }}
    >
      <div className="max-w-3xl">
        <div className="grid grid-cols-2 divide-x border-y py-5">
          {[doubled, operations].map((n, i) => (
            <div key={labels[i]} className="row-span-2 grid grid-rows-subgrid gap-y-3 pr-2 last:pl-5 @xl/figure:last:pl-10">
              <div className="text-base leading-tight font-medium text-balance @xl/figure:text-xl">{labels[i]}</div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className={figureNumber}>{n}</span>
                <span className="text-sm text-muted-foreground @xl/figure:text-base">
                  <Trans>comune</Trans>
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-7 grid items-center gap-6 @xl/figure:grid-cols-2 @xl/figure:gap-10">
          <div className="grid grid-cols-[repeat(17,1fr)] gap-1">
            {Array.from({ length: doubled }, (_, i) => (
              <span key={i} className={`aspect-square rounded-xs ${i < development ? 'bg-choropleth-5' : 'bg-foreground/20'}`} />
            ))}
          </div>
          <div>
            <p className="text-lg font-semibold text-choropleth-5 tabular-nums @xl/figure:text-2xl">
              <Trans>
                {development} din {doubled} de comune
              </Trans>
            </p>
            <p className="mt-2 leading-6 text-pretty @xl/figure:text-lg">
              <Trans>Peste 80% din creșterea plăților totale a venit din secțiunea de dezvoltare.</Trans>
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              <Trans>
                Fiecare pătrat reprezintă o comună. În cele {doubled - development} marcate cu gri, contribuția a fost de cel mult
                80%.
              </Trans>
            </p>
          </div>
        </div>
      </div>
    </NationalFigure>
  )
}
