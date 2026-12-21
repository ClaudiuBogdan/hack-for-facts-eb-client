import { number, value } from '../../findings/national-values'
import { captions } from '../captions'
import { Plate } from './plate'

const rows = [
  ['București', value('ILFOV.capital')],
  ['Celelalte 40 de județe', value('ILFOV.counties')],
] as const
const maximum = Math.max(...rows.map(([, count]) => count))

export function Ilfov() {
  const copy = captions.ilfov
  return (
    <Plate title={copy.title} intro={copy.intro} note={copy.note} sources={['R41']}
      columns={['Ultima reședință anterioară', 'Persoane']} rows={rows}>
      <dl className="space-y-5">
        {rows.map(([label, count]) => (
          <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-2" key={label}>
            <dt className="font-medium">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums text-(--blue)">{number(count)}</dd>
            <dd aria-hidden="true" className="col-span-2 h-4 rounded-sm bg-(--blue)" style={{ width: (100 * count) / maximum + '%' }} />
          </div>
        ))}
      </dl>
    </Plate>
  )
}
