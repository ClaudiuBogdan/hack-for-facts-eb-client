import { captions } from '../edition/captions'
import { useId } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { NationalFigure } from './national'
import { figureNumber, number, value } from './national-values'
import { Settlement } from './settlement'

function Road() {
  const tree = useId()
  return (
    <div className="relative flex aspect-[640/86] items-end justify-between text-choropleth-5">
      <svg viewBox="0 0 640 86" className="absolute inset-x-0 bottom-0 w-full" fill="currentColor">
        <defs>
          <g id={tree}>
            <path d="M-6 0 0-22 6 0H1V5H-1V0Z" />
          </g>
        </defs>
        <circle cx="440" cy="24" r="20" opacity=".14" />
        <path opacity=".1" d="M0 64Q64 42 98 50T190 37Q250 9 328 43T491 43Q550 26 640 58V84H0Z" />
        <path opacity=".13" d="M0 70Q110 36 195 61T350 61Q425 35 487 56T640 62V84H0Z" />
        <path opacity=".2" d="M0 80Q98 48 200 71T406 72T640 75V84H0Z" />
        <g opacity=".7">
          {[135, 148, 157, 224, 232, 398, 411, 479, 504].map((x, i) => (
            <use href={`#${tree}`} key={x} transform={`translate(${x} 78) scale(${1 - (i % 3) * 0.19})`} />
          ))}
        </g>
        <path d="M0 84H640" fill="none" stroke="currentColor" strokeWidth="4" />
        <g transform="translate(296 62)">
          <path d="M0 17V9L6 8L12 0H27L35 8L44 11Q46 12 46 17Z" />
          <path className="fill-background" d="M10 8L14 2H19V8ZM22 8V2H26L32 8Z" />
          <circle cx="10" cy="17" r="4" />
          <circle cx="36" cy="17" r="4" />
        </g>
      </svg>
      <Settlement rural />
      <Settlement rural={false} />
    </div>
  )
}

export function RoadAccess() {
  const { t } = useLingui()
  const limit = number(value('ADM.limit'))
  const total = value('ADM.small')
  const minutes = value('ADM.minutes')
  const groups = [
    { label: t`Cel mult ${minutes} de minute`, count: value('ADM.near'), ink: 'bg-choropleth-5' },
    { label: t`Peste ${minutes} de minute`, count: value('ADM.far'), ink: 'bg-choropleth-3' },
    { label: t`Date insuficiente`, count: value('ADM.unknown'), ink: 'bg-muted-foreground/50' },
  ]
  return (
    <NationalFigure
      title={captions.access.title}
      intro={
        <Trans>
          Am găsit <strong>{total} de comune</strong> cu cel mult {limit} de persoane după domiciliu la 1 ianuarie 2025. Cât ar dura drumul cu mașina până la un oraș pentru majoritatea locuitorilor fiecărei comune?
        </Trans>
      }
      claims={[
        'ADM.limit',
        'ADM.small',
        'ADM.minutes',
        'ADM.near',
        'ADM.far',
        'ADM.unknown',
      ]}
      note={captions.access.note}
      table={{
        caption: t`Timp estimat până la oraș pentru majoritatea populației`,
        columns: [t`Durată`, t`Comune`],
        rows: groups.map((r) => [r.label, String(r.count)]),
      }}
    >
      <div className="max-w-4xl">
        <Road />
        <div className="mt-1 flex h-5 @xl/figure:h-8">
          {groups.map((r) => (
            <div key={r.label} className={r.ink} style={{ width: `${(100 * r.count) / total}%` }} />
          ))}
        </div>
        <div className="mt-4 grid divide-y @xl/figure:mt-6 @xl/figure:grid-cols-3 @xl/figure:gap-4 @xl/figure:divide-y-0">
          {groups.map((r) => (
            <div
              key={r.label}
              className="flex items-center gap-2 py-2 @xl/figure:grid @xl/figure:grid-cols-[auto_1fr] @xl/figure:gap-y-2"
            >
              <span className={`size-3 ${r.ink}`} />
              <span className="grow text-sm font-medium @xs/figure:text-base @xl/figure:text-lg">{r.label}</span>
              <p className="col-start-2 flex items-baseline gap-1">
                <span className={figureNumber}>{r.count}</span>
                <span className="text-xs text-muted-foreground @xl/figure:text-base">
                  <Trans>comune</Trans>
                </span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </NationalFigure>
  )
}
