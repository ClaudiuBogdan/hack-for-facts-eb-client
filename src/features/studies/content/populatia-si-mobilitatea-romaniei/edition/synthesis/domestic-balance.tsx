import { useEffect, useRef, useState } from 'react'
import { FRAME_OUTLINE } from '../../findings/d01.morph.frame'
import { DOTS_COUNTY_BORDERS } from '../../findings/d01.morph.dots'
import { changeCell, number, signed, trend } from '../../findings/national-values'
import { loadData, type MapData } from '../../findings/territory-data'
import { captions } from '../captions'
import { Plate, Choice } from './plate'
import { LEGEND, HINT } from './theme'
import data from './data.json'

const metrics = ['Tot teritoriul', 'Centru', 'Împrejurimi']
const cities = data.metro
  .map((city) => ({
    ...city,
    label: city.id === '179132' ? 'București–Ilfov' : city.name,
    balances: [city.netCore + city.netRing, city.netCore, city.netRing],
  }))
  .sort((a, b) => a.label.localeCompare(b.label, 'ro'))
const ranked = [...cities].sort((a, b) => b.balances[0] - a.balances[0])
const positive = ranked.filter((c) => c.balances[0] > 0)
const rows = ranked.map((c) => [c.label, changeCell(c.balances[0]), changeCell(c.netCore), changeCell(c.netRing), changeCell(c.dc + c.dr)])

function footprint(map: MapData, id: string) {
  const { geometry, territories } = map
  const area = territories.find((t) => geometry.siruta[t.core] === id)
  if (!area) return ''
  return [area.core, ...area.listed.keys()].map((index) => geometry.paths[index]).join(' ')
}

export function DomesticBalance() {
  const picker = useRef<HTMLSelectElement>(null)
  const [metric, setMetric] = useState(0)
  const [selected, select] = useState('125347') // Slatina, the example in chapter 4
  const [hover, setHover] = useState<string>()
  const [map, setMap] = useState<MapData>()
  useEffect(() => {
    let mounted = true
    void loadData()
      .then((result) => {
        if (mounted) setMap(result)
      })
      .catch(() => {
        /* Keep the points, picker and table available. */
      })
    return () => {
      mounted = false
    }
  }, [])
  const active = cities.find((c) => c.id === (hover ?? selected))!
  const up = cities.filter((c) => c.balances[metric] > 0).length
  const down = cities.filter((c) => c.balances[metric] < 0).length
  const choose = (id: string) => {
    select(id)
    setHover(undefined)
  }
  const caption = captions.sold
  return (
    <Plate
      title={caption.title}
      intro={caption.intro}
      note={caption.note}
      sources={['LAW', 'POP307A', 'POP308A', 'POP310E', 'POP309E', 'POP301B', 'POP302B', 'POP107D', 'BORDERS']}
      columns={['Teritoriu', 'Sold intern', 'Centru', 'Împrejurimi', 'Variația populației după domiciliu']}
      rows={rows}
    >
      <div className="grid items-start gap-6 @min-[761px]/edition:grid-cols-[1.65fr_1fr]">
        <div className="min-w-0 text-center">
          <Choice label="Pentru ce parte a teritoriului afișăm soldul?" options={metrics} active={metric} set={setMetric} />
          <svg viewBox="-60 -50 4120 2930" className="mt-4 block w-full" aria-hidden="true" onPointerLeave={() => setHover(undefined)}>
            <path d={FRAME_OUTLINE} fill="var(--land)" stroke="var(--edge)" strokeWidth="8" />
            <path d={DOTS_COUNTY_BORDERS} fill="none" stroke="var(--edge)" opacity=".55" strokeWidth="4" />
            {map && <path d={footprint(map, active.id)} fill="var(--edge)" fillOpacity=".32" stroke="currentColor" strokeWidth="3" />}
            {cities.map((c) => {
              const n = c.balances[metric]
              const selectedCity = active.id === c.id
              return (
                <g
                  key={c.id}
                  data-city={c.id}
                  transform={`translate(${c.x} ${c.y})`}
                  className="cursor-pointer"
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setHover(c.id)
                  }}
                  onPointerLeave={() => setHover(undefined)}
                  onClick={() => choose(c.id)}
                >
                  <title>
                    {c.label} · {signed(n)}
                  </title>
                  <circle r="65" fill="transparent" />
                  {selectedCity && <circle r="58" fill="none" stroke="currentColor" strokeWidth="10" />}
                  {n > 0 ? (
                    <rect
                      x="-33"
                      y="-33"
                      width="66"
                      height="66"
                      transform="rotate(45)"
                      fill="var(--blue)"
                      stroke="var(--paper)"
                      strokeWidth="7"
                    />
                  ) : (
                    <circle r="36" fill={n < 0 ? 'var(--decline)' : 'var(--edge)'} stroke="var(--paper)" strokeWidth="7" />
                  )}
                </g>
              )
            })}
          </svg>
          <div className={LEGEND + ' mt-3 justify-center'} aria-live="polite">
            <span>
              <i className="size-2.5 rotate-45 bg-(--blue)" /> {up} cu mai multe sosiri
            </span>
            <span>
              <i className="size-3 rounded-full bg-(--decline)" /> {down} cu mai multe plecări
            </span>
          </div>
        </div>
        <div className="min-w-0">
          <label className="block text-sm font-medium">
            Alege un teritoriu
            <select
              ref={picker}
              className="mt-2 block h-11 w-full rounded-md border bg-background px-3 text-base"
              value={selected}
              onChange={(e) => choose(e.target.value)}
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-5" aria-live="polite">
            <h4 className="text-xl font-semibold">{active.label}</h4>
            <p className={HINT + ' mb-3 mt-1'}>Schimbări de domiciliu în țară, 2021–2025</p>
            <dl className="tabular-nums">
              {metrics.map((name, i) => (
                <div key={name} className={'flex justify-between gap-2 border-t py-2 ' + (metric === i ? 'font-bold' : '')}>
                  <dt>{name}</dt>
                  <dd data-trend={trend(active.balances[i])}>{signed(active.balances[i])}</dd>
                </div>
              ))}
            </dl>
            <p className={HINT + ' mt-3'}>
              În tot teritoriul, populația după domiciliu {active.dc + active.dr > 0 ? 'a crescut' : 'a scăzut'} cu{' '}
              <strong className="text-foreground">{number(Math.abs(active.dc + active.dr))}</strong> de persoane.
            </p>
          </div>
        </div>
      </div>
      <h4 className="mb-2 mt-7 font-semibold">Cele {positive.length} teritorii cu mai multe sosiri decât plecări</h4>
      <ol className="columns-1 gap-8 @min-[680px]/edition:columns-2">
        {positive.map((c) => (
          <li className="break-inside-avoid border-t" key={c.id}>
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm hover:underline aria-pressed:font-bold"
              aria-pressed={selected === c.id}
              onClick={() => {
                choose(c.id)
                setMetric(0)
                picker.current?.focus({ preventScroll: true })
                picker.current?.scrollIntoView({ block: 'center' })
              }}
            >
              {c.label}
              <span className="font-semibold tabular-nums text-(--blue)">{signed(c.balances[0])}</span>
            </button>
          </li>
        ))}
      </ol>
    </Plate>
  )
}
