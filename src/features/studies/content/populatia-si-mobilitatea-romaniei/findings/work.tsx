import { captions } from '../edition/captions'
import { Trans, useLingui } from '@lingui/react/macro'
import { NationalFigure } from './national'
import { figureNumber, fraction } from './national-values'
import { useBarReveal } from './use-bar-reveal'
import { Settlement } from './settlement'

export function Workplace() {
  const plot = useBarReveal()
  const { t } = useLingui()
  const areas = [
    { ...fraction('R516.rural'), label: t`Mediul rural`, rural: true },
    { ...fraction('R516.urban'), label: t`Mediul urban`, rural: false },
  ]
  return (
    <NationalFigure
      title={captions.work.title}
      intro={<Trans>În 2021, munca în altă localitate era mai frecventă în rândul persoanelor ocupate din mediul rural.</Trans>}
      claims={['R516.rural', 'R516.urban']}
      note={captions.work.note}
      table={{
        caption: t`Locul de muncă în 2021`,
        columns: [t`Reședință`, t`În altă localitate din țară`, t`Total persoane ocupate`, t`Pondere`],
        rows: areas.map((a) => [a.label, a.part, a.total, a.share]),
      }}
    >
      <div ref={plot} className="max-w-3xl space-y-8 @xl/figure:space-y-10">
        {areas.map((a) => (
          <div key={a.label} className="text-choropleth-5">
            <div className="flex items-end gap-2 @xl/figure:gap-6">
              <Settlement rural={a.rural} />
              <div className="mb-2 grow @xl/figure:mb-3">
                <p className="text-sm font-semibold text-foreground @sm/figure:text-base @xl/figure:text-xl">{a.label}</p>
              </div>
              <p className={`${figureNumber} mb-2 @xl/figure:mb-3`}>{a.share}</p>
            </div>
            <div className="h-5 bg-foreground/10 @xl/figure:h-7">
              <div data-bar className="h-full origin-left bg-current" style={{ width: `${a.width}%` }} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground tabular-nums @xl/figure:text-base">
              <Trans>
                {a.part} din {a.total} persoane ocupate
              </Trans>
            </p>
          </div>
        ))}
      </div>
    </NationalFigure>
  )
}
