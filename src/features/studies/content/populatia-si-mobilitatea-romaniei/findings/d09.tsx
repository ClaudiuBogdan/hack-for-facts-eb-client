import { captions } from '../edition/captions'
import { useId } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { NationalFigure } from './national'
import { figureNumber, value } from './national-values'

const total = value('D09.total')
const share = value('D09.share')
const relative = value('D09.relative')
const both = value('D09.both')
const decline = value('D09.decline')

// Each arrow is one territory. Its direction is the change in headcount.
// Keep the two groups with a rising share next to each other.
function Arrows() {
  const id = useId()
  return (
    <svg viewBox="0 0 200 200" className="mx-auto w-full max-w-64 @2xl/figure:max-w-80">
      <defs>
        <path
          id={id}
          d="M4 4 15 15M5 15H15V5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </defs>
      {Array.from({ length: total }, (_, i) => (
        <use
          key={i}
          data-trend={i >= relative && i < share ? 'up' : 'down'}
          data-share-loss={i >= share}
          href={`#${id}`}
          className={i < relative ? 'text-choropleth-5' : i < share ? 'text-chart-sky' : 'text-muted-foreground'}
          transform={`translate(${(i % 10) * 20},${Math.floor(i / 10) * 20})${i >= relative && i < share ? ' translate(0 19) scale(1 -1)' : ''}`}
        />
      ))}
    </svg>
  )
}

export function MetroChange() {
  const { t } = useLingui()
  const rows = [
    { count: relative, rising: false, losingShare: false, label: t`Pondere mai mare, dar mai puțini oameni`, ink: 'text-choropleth-5' },
    { count: both, rising: true, losingShare: false, label: t`Pondere mai mare și mai mulți oameni`, ink: 'text-chart-sky' },
    { count: decline, rising: false, losingShare: true, label: t`Pondere mai mică și mai puțini oameni`, ink: 'text-muted-foreground' },
  ]
  return (
    <NationalFigure
      title={captions.d09.title}
      intro={
        <Trans>
          Între 1 ianuarie 2021 și 1 ianuarie 2026, în{' '}
          <strong>
            {share} din {total} de teritorii metropolitane
          </strong>{' '}
          a crescut ponderea celor cu domiciliul în împrejurimi. În cele mai multe cazuri, numărul lor a scăzut.
        </Trans>
      }
      claims={['D09.total', 'D09.share', 'D09.relative', 'D09.both', 'D09.decline']}
      note={captions.d09.note}
      table={{
        caption: t`Schimbarea în împrejurimi, 2021–2026`,
        columns: [t`Evoluție`, t`Teritorii`],
        rows: rows.map((row) => [row.label, String(row.count)]),
      }}
    >
      <div className="grid items-center gap-6 @2xl/figure:grid-cols-[2fr_3fr] @2xl/figure:gap-10 @4xl/figure:gap-16">
        <div>
          <p className="mb-3 text-center text-sm font-medium">
            <Trans>O săgeată pentru fiecare teritoriu, după numărul de persoane din împrejurimi</Trans>
          </p>
          <Arrows />
        </div>
        <div className="divide-y">
          {rows.map(({ count, label, ink, rising, losingShare }) => (
            <div className="flex items-center gap-2 py-3 @2xl/figure:gap-6 @2xl/figure:py-5" key={label}>
              <span
                data-trend={rising ? 'up' : 'down'}
                data-share-loss={losingShare}
                className={`flex items-center gap-2 @2xl/figure:gap-6 ${ink}`}
              >
                <span className={`${figureNumber} w-[2ch] shrink-0 text-right`}>{count}</span>
                <span className="text-3xl leading-none font-semibold">{rising ? '↗' : '↘'}</span>
              </span>
              <span className="text-base leading-snug text-pretty @2xl/figure:text-xl">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </NationalFigure>
  )
}
