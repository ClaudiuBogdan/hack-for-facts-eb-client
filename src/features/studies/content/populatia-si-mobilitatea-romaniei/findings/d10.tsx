import { captions } from '../edition/captions'
import { Trans, useLingui } from '@lingui/react/macro'
import { BOUNDARY_CENTRES } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/national-findings'
import { NationalFigure } from './national'
import { changeCell, signed, trend, value } from './national-values'

const changes = BOUNDARY_CENTRES.map(({ core, city }) => ({
  city,
  legal: value(`D10.${core}.legal`),
  functional: value(`D10.${core}.functional`),
}))
const maximum = Math.max(...changes.flatMap(({ legal, functional }) => [Math.abs(legal), Math.abs(functional)]))

function Change({ delta }: { readonly delta: number }) {
  const width = `${(Math.abs(delta) / maximum) * 100}%`
  return (
    <div
      data-trend={trend(delta)}
      className={`relative flex items-center ${delta < 0 ? 'justify-end text-foreground' : 'justify-start text-choropleth-5'}`}
    >
      <span className="absolute -bottom-1 h-0.5 bg-current @xl/figure:hidden" style={{ width }} />
      <span className="relative flex w-full items-center @xl/figure:w-[calc(100%-8ch)]">
        <span
          className={`absolute hidden h-3.5 bg-current @xl/figure:block ${delta < 0 ? 'right-0' : 'left-0'}`}
          style={{ width }}
        />
        <span className={`w-full font-semibold tabular-nums @xl/figure:hidden ${delta < 0 ? 'text-right' : 'text-left'}`}>
          {signed(delta)}
        </span>
        <span
          className="absolute hidden px-2 font-semibold tabular-nums @xl/figure:block"
          style={delta < 0 ? { right: width } : { left: width }}
        >
          {signed(delta)}
        </span>
      </span>
    </div>
  )
}

export function Boundaries() {
  const { t } = useLingui()
  const reversed = value('D10.reverse')
  const total = value('D10.total')
  const labels = [t`Oraș central`, t`Lege`, t`Eurostat`]
  return (
    <NationalFigure
      title={captions.d10.title}
      intro={
        <Trans>
          Pentru{' '}
          <strong>
            {reversed} din cele {total} de orașe
          </strong>{' '}
          comparate, numărul persoanelor cu domiciliul în împrejurimi a scăzut după delimitarea din lege și a crescut după cea a
          Eurostat. Am exclus orașul central din ambele calcule.
        </Trans>
      }
      claims={[
        'D10.reverse',
        'D10.total',
        ...BOUNDARY_CENTRES.flatMap(({ core }) => [`D10.${core}.legal`, `D10.${core}.functional`]),
      ]}
      note={captions.d10.note}
      table={{
        caption: t`Schimbarea populației după domiciliu în împrejurimi, 1 ianuarie 2021 – 1 ianuarie 2026`,
        columns: labels,
        rows: changes.map((r) => [r.city, changeCell(r.legal), changeCell(r.functional)]),
      }}
    >
      <p className="mb-4 text-sm font-medium text-pretty">
        <Trans>Schimbarea în persoane, de la 1 ianuarie 2021 la 1 ianuarie 2026</Trans>
      </p>
      <div className="grid grid-cols-[6.5rem_1fr_1fr] gap-x-2 text-sm @xs/figure:gap-x-3 @md/figure:grid-cols-[12rem_1fr_1fr] @xl/figure:text-base @2xl/figure:grid-cols-[14rem_1fr_1fr] @2xl/figure:gap-x-5">
        <div className="col-span-full grid grid-cols-subgrid border-b border-foreground/50 pb-2 font-semibold">
          <span>{labels[0]}</span>
          <span className="text-right">
            <span className="@xl/figure:hidden">{labels[1]}</span>
            <span className="hidden @xl/figure:inline">
              <Trans>Delimitarea din lege</Trans>
            </span>
          </span>
          <span className="text-choropleth-5">
            <span className="@xl/figure:hidden">{labels[2]}</span>
            <span className="hidden @xl/figure:inline">
              <Trans>Zona funcțională Eurostat</Trans>
            </span>
          </span>
        </div>
        {changes.map(({ city, legal, functional }) => (
          <div key={city} className="col-span-full grid grid-cols-subgrid items-center border-b py-2 leading-tight">
            <span>{city}</span>
            <Change delta={legal} />
            <Change delta={functional} />
          </div>
        ))}
      </div>
    </NationalFigure>
  )
}
