import { useState } from 'react'
import geography from '@/features/statistics/data/county-shapes.json'
import { captions } from '../captions'
import { number } from '../../findings/national-values'
import { Choice, Plate } from './plate'
import { percent } from './format'
import values from './work-counties.json'

type Group = { total: number; within: number; outside: number }
type Area = 'rural' | 'urban'
const workplace: Record<string, Record<Area, Group | null>> = values
const counties = geography.counties.map(shape => ({ ...shape, ...workplace[shape.code] }))
const caption = captions.judete
const colors = ['#e5efff', '#bfd8ff', '#85b3f8', '#447bce', '#204daf', '#122e68']
const bands = ['sub 10%', '10–<20%', '20–<30%', '30–<40%', '40–<50%', '50% sau mai mult']

function share(group: Group) {
  return 100 * (group.within + group.outside) / group.total
}

function cells(group: Group | null) {
  return group ? [group.within, group.outside, group.total, percent(share(group), 2)] : ['—', '—', '—', '—']
}

const rows = counties.map(c => [c.name, ...cells(c.rural), ...cells(c.urban)])
const columns = ['Rural', 'Urban'].flatMap(label => [
  label + ' · altă localitate din județ', label + ' · alt județ', label + ' · total persoane ocupate', label + ' · în altă localitate din țară (%)',
])

export function WorkplaceCounties() {
  const [area, setArea] = useState<Area>('rural')
  const [code, setCode] = useState('PH')
  const selected = counties.find(c => c.code === code)!
  const group = selected[area]
  return (
    <Plate title={caption.title} intro={caption.intro} note={caption.note} sources={['R516', 'R519']} columns={['Județ', ...columns]} rows={rows}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Choice options={['Rural', 'Urban']} active={area === 'rural' ? 0 : 1}
          set={index => setArea(index === 0 ? 'rural' : 'urban')} label="Mediul de reședință" />
        <select className="h-11 max-w-full rounded-md border bg-background px-2 text-sm font-medium"
          aria-label="Alege județul" value={code} onChange={event => setCode(event.target.value)}>
          {counties.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </div>
      <div className="mt-5 grid items-center gap-6 @min-[761px]/edition:grid-cols-[minmax(0,1fr)_15rem]">
        <div>
          <svg viewBox="-4 -4 648 462" className="mx-auto block w-full max-w-[740px]" aria-hidden="true">
            {counties.map(c => {
              const data = c[area]
              const level = data ? Math.min(5, Math.floor(share(data) / 10)) : -1
              return (
                <g key={c.code} data-county={c.code} className="cursor-pointer"
                  onClick={() => setCode(c.code)}
                  onPointerEnter={event => { if (event.pointerType === 'mouse') setCode(c.code) }}>
                  <path d={c.d} fill={colors[level] ?? '#d6d6d6'} stroke="var(--paper)" strokeWidth="1.25" fillRule="evenodd" />
                  <text x={c.label[0]} y={c.label[1]} dy=".35em" textAnchor="middle" pointerEvents="none"
                    fontSize={c.code === 'B' ? 10 : 14} fontWeight="650" fill={level >= 3 ? '#fff' : '#10274e'}>{c.code}</text>
                </g>
              )
            })}
            <path d={selected.d} fill="none" stroke="var(--paper)" strokeWidth="4" pointerEvents="none" />
            <path d={selected.d} fill="none" stroke="currentColor" strokeWidth="2" pointerEvents="none" />
          </svg>
          <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs tabular-nums">
            {bands.map((band, i) => <span className="inline-flex items-center gap-1.5" key={band}>
              <span className="size-3 rounded-sm" style={{ background: colors[i] }} />{band}
            </span>)}
            {area === 'rural' && <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm bg-[#d6d6d6]" />fără mediu rural</span>}
          </div>
        </div>
        <div aria-live="polite" aria-atomic="true" className="space-y-3 border-t pt-4 tabular-nums @min-[761px]/edition:border-0 @min-[761px]/edition:pt-0">
          <p className="text-base font-semibold">{selected.name} · {area}</p>
          {group ? (
            <>
              <p className="text-4xl font-semibold tracking-tight text-(--blue)">{percent(share(group), 2)}</p>
              <p className="text-sm leading-relaxed">{number(group.within + group.outside)} din {number(group.total)} persoane ocupate lucrau în altă localitate din România.</p>
              <dl className="text-sm">
                <div className="flex justify-between gap-2 border-t py-2"><dt>În același județ</dt><dd className="font-semibold">{number(group.within)}</dd></div>
                <div className="flex justify-between gap-2 border-t py-2"><dt>În alt județ</dt><dd className="font-semibold">{number(group.outside)}</dd></div>
              </dl>
            </>
          ) : <p className="text-sm">Bucureștiul are doar populație urbană. Alege „Urban” pentru a vedea rezultatul.</p>}
        </div>
      </div>
    </Plate>
  )
}
