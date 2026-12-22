import { captions } from '../edition/captions'
import { Trans, useLingui } from '@lingui/react/macro'
import { NationalFigure } from './national'
import { figureNumber, value } from './national-values'

const townsPerSegment = 5
const declining = value('D16.decline')
const receiving = value('D16.receive')
const majority = value('D16.majority')

export function SchoolTowns() {
  const { t } = useLingui()
  const rows = [
    { count: declining, label: t`de orașe au pierdut locuitori între recensămintele din 2011 și 2021.`, ink: 'bg-chart-5' },
    { count: receiving, label: t`dintre ele au primit repartizări de la școli din aceste comune.`, ink: 'bg-choropleth-3' },
    {
      count: majority,
      label: t`de orașe în care peste jumătate dintre elevii repartizați la liceele din oraș proveneau de la școli din aceste comune.`,
      ink: 'bg-choropleth-5',
    },
  ]
  return (
    <NationalFigure
      title={captions.d16.title}
      intro={
        <Trans>
          Am urmărit repartizările la liceu din <strong>iulie 2026</strong> de la școlile din comune către liceele din orașe. Am
          inclus doar comune și orașe din afara teritoriilor metropolitane. Dintre cele 120 de orașe în declin, 112 au oferit locuri la liceu.
        </Trans>
      }
      claims={['D16.decline', 'D16.receive', 'D16.majority']}
      note={captions.d16.note}
      table={{
        caption: t`Orașe cu populație în scădere, grupuri incluse succesiv`,
        columns: [t`Criteriu`, t`Orașe`],
        rows: rows.map((row) => [row.label, String(row.count)]),
      }}
    >
      <div className="max-w-4xl space-y-5 @xl/figure:space-y-6">
        {rows.map(({ count, label, ink }) => (
          <div key={label} className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 @xl/figure:gap-x-6">
            <span className={`${figureNumber} w-[3ch] text-left ${count === majority ? 'text-choropleth-5' : 'text-foreground'}`}>
              {count}
            </span>
            <span className="text-sm leading-snug text-pretty @sm/figure:text-base @2xl/figure:text-lg">{label}</span>
            <div className="col-span-full flex h-4 gap-0.5 @xl/figure:col-start-2 @xl/figure:h-6">
              {Array.from({ length: declining / townsPerSegment }, (_, i) => (
                <span
                  key={i}
                  data-loss={count === declining && i * townsPerSegment < count}
                  className={`flex-1 rounded-xs ${i * townsPerSegment < count ? ink : 'ring-1 ring-inset ring-foreground/20'}`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        <Trans>Un segment reprezintă cinci orașe. Fiecare rând este inclus în cel de deasupra.</Trans>
      </p>
    </NationalFigure>
  )
}
