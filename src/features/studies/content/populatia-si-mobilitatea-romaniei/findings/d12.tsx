import { captions } from '../edition/captions'
import { useId } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { NationalFigure } from './national'
import { figureNumber, fraction, number, value } from './national-values'

function Hundred({ homes, percent }: { readonly homes: boolean; readonly percent: number }) {
  const id = useId()
  const filled = Math.round(percent)
  return (
    <svg viewBox="0 0 200 200" className="mt-3 block w-full max-w-72 @xl/figure:mt-4" fill="currentColor">
      <defs>
        <g id={id}>
          {homes ? (
            <path d="M1 9L10 1L19 9V10H17V18H12V12H8V18H3V10H1Z" />
          ) : (
            <>
              <circle cx="10" cy="5" r="4" />
              <path d="M2 18V15Q2 10 8 10L10 15L12 10Q18 10 18 15V18Z" />
            </>
          )}
        </g>
      </defs>
      {Array.from({ length: 100 }, (_, i) => (
        <use
          href={`#${id}`}
          key={i}
          x={(i % 10) * 20}
          y={Math.floor(i / 10) * 20}
          className={i < filled ? 'text-choropleth-5' : 'text-foreground/25'}
        />
      ))}
    </svg>
  )
}

export function HomesAndWork() {
  const { t } = useLingui()
  const units = number(value('D12.units'))
  const rows = [
    { ...fraction('D12.homes'), homes: true, label: t`Locuințe terminate` },
    { ...fraction('M03.employees.surroundings'), homes: false, label: t`Salariați, media anuală` },
  ]
  return (
    <NationalFigure
      title={captions.d12.title}
      intro={
        <Trans>
          În 2024, ce pondere aveau în totalul țării cele <strong>{units} de comune și orașe</strong> din teritoriile
          metropolitane, fără municipiile centrale?
        </Trans>
      }
      claims={['D12.units', 'D12.homes', 'M03.employees.surroundings']}
      note={captions.d12.note}
      table={{
        caption: t`Ponderea împrejurimilor în 2024`,
        columns: [t`Indicator`, t`Împrejurimi`, t`România`, t`Pondere`],
        rows: rows.map((r) => [r.label, r.part, r.total, r.share]),
      }}
    >
      <div className="grid max-w-3xl grid-cols-2 gap-x-5 @sm/figure:gap-x-10 @xl/figure:gap-x-16">
        {rows.map((r) => (
          <div key={r.label} className="row-span-4 grid grid-rows-subgrid">
            <p className="mb-2 text-base leading-tight font-medium text-balance @lg/figure:text-xl">{r.label}</p>
            <p className={`${figureNumber} text-choropleth-5`}>{r.share}</p>
            <p className="mt-2 text-sm text-muted-foreground tabular-nums @xl/figure:text-base">
              <Trans>
                {r.part} din {r.total}
              </Trans>
            </p>
            <Hundred homes={r.homes} percent={r.width} />
          </div>
        ))}
      </div>
    </NationalFigure>
  )
}
