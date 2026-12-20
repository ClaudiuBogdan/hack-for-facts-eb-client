import { captions } from '../captions'
import { DELTA, HINT, LEGEND, RATIO } from './theme'
import { useId, useState } from 'react'
import { ChartScatter, ChevronDown, Map, X } from 'lucide-react'
import { FRAME_OUTLINE } from '../../findings/d01.morph.frame'
import { DOTS_COUNTY_BORDERS } from '../../findings/d01.morph.dots'
import { changeCell, signed, trend } from '../../findings/national-values'
import { CityPicker } from './city-picker'
import { useStudyLinks } from '../links'
import { Choice, Plate } from './plate'
import { playUrl } from './format'
import data from './data.json'

type City = (typeof data.metro)[number]
const total = (r: City) => r.dc + r.dr
const towns = [...data.metro].sort((a, b) => a.name.localeCompare(b.name, 'ro'))
const plus = towns.filter((r) => total(r) > 0)
const shrinking = towns.filter((r) => total(r) < 0)
const gainRing = towns.filter((r) => r.dr > 0)
const offset = gainRing.filter((r) => total(r) > 0)
const plotted = [...shrinking, ...plus]
const rows = towns.map((r) => [r.name, r.core, r.core + r.dc, r.outer, r.outer + r.dr, changeCell(total(r))])
const cases = [
  ['Au pierdut locuitori atât orașul, cât și împrejurimile', shrinking.filter((r) => r.dr < 0)],
  ['Creșterea din jur nu a acoperit pierderea orașului', shrinking.filter((r) => r.dr > 0)],
  ['Creșterea din jur a depășit pierderea orașului', offset],
  ['Orașul a câștigat mai mult decât au pierdut împrejurimile', plus.filter((r) => r.dr < 0)],
] as const
const x = (n: number) => 70 + (n + 8) * 47
const y = (n: number) => 22 + (9 - n) * 29

function Axes() {
  return (
    <g
      className="text-[22px] @min-[481px]/edition:text-[17px] @min-[761px]/edition:text-[15px] @min-[985px]/edition:text-[13px]"
      fill="currentColor"
    >
      <path d={`M${x(-8)} ${y(9)}H${x(3)}V${y(-3)}L${x(-8)} ${y(8)}Z`} fill="var(--blue)" opacity=".08" />
      {[-8, -6, -4, -2, 0, 2].map((n) => (
        <g key={n}>
          <path d={`M${x(n)} 22V${y(-5)}`} stroke="currentColor" opacity={n === 0 ? 0.6 : 0.12} />
          <text x={x(n)} y={y(-5) + 23} textAnchor="middle">
            {signed(n)}%
          </text>
        </g>
      ))}
      {[-4, -2, 0, 2, 4, 6, 8].map((n) => (
        <g key={n}>
          <path d={`M70 ${y(n)}H${x(3)}`} stroke="currentColor" opacity={n === 0 ? 0.6 : 0.12} />
          <text x={60} y={y(n) + 5} textAnchor="end">
            {signed(n)}%
          </text>
        </g>
      ))}
      <path d={`M70 ${y(8)}L${x(3)} ${y(-3)}`} stroke="currentColor" opacity=".8" strokeDasharray="4 4" />
      <text x="70" y="12">
        Împrejurimi ↑
      </text>
      <text x={x(3)} y="477" textAnchor="end">
        Centru →
      </text>
    </g>
  )
}
export function Metro() {
  const markerId = useId()
  const [active, pick] = useState<City>()
  const [hover, setHover] = useState<{
    city: City
    left: number
    top: number
  }>()
  const range = active ? Math.max(Math.abs(active.dc), Math.abs(active.dr), Math.abs(total(active))) : 1
  const [view, setView] = useState(0)
  const { url } = useStudyLinks()
  const select = (c?: City) => {
    pick(c)
    setHover(undefined)
  }
  return (
    <Plate
      title={captions.metro.title}
      sources={['POP107D', 'LAW']}
      note={captions.metro.note}
      columns={['Centru', 'Centru · 2021', 'Centru · 2026', 'Împrejurimi · 2021', 'Împrejurimi · 2026', 'Schimbare totală']}
      rows={rows}
    >
      <div className="grid items-start gap-3 @min-[761px]/edition:grid-cols-[0.8fr_1.3fr] @min-[761px]/edition:grid-rows-[auto_1fr] @min-[761px]/edition:gap-x-[5%] @min-[761px]/edition:gap-y-0">
        <div className="min-w-0 pt-1">
          <div className={RATIO + ' text-(--decline)'}>
            {shrinking.length}
            <span>din {towns.length}</span>
          </div>
          <p className="mt-2.5 text-[clamp(20px,2.4cqw,28px)] leading-tight font-[540] tracking-tight text-balance">
            aveau în 2026 mai puțini locuitori după domiciliu decât în 2021.
          </p>
        </div>
        <div
          className="relative min-w-0 text-center @min-[761px]/edition:col-start-2 @min-[761px]/edition:row-span-2 @min-[761px]/edition:row-start-1"
          onPointerLeave={() => setHover(undefined)}
        >
          {hover && (
            <span
              className="pointer-events-none absolute z-10 w-max max-w-[205px] -translate-x-1/2 -translate-y-[calc(100%+6px)] rounded-md bg-foreground px-2.5 py-1.5 text-[13px] font-medium text-background after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-4 after:border-transparent after:border-t-foreground [&_b]:ml-1 [&_b]:whitespace-nowrap"
              aria-hidden="true"
              style={{ left: hover.left, top: hover.top }}
            >
              {hover.city.name} <b>{signed(total(hover.city))}</b>
            </span>
          )}
          <Choice
            active={view}
            set={setView}
            options={[
              { text: 'Hartă', icon: <Map aria-hidden size={16} /> },
              {
                text: 'Centru și împrejurimi',
                icon: <ChartScatter aria-hidden size={16} />,
              },
            ]}
            label="Reprezentarea teritoriilor"
          />
          <svg
            className="mx-auto mt-2.5 block aspect-[1.38] w-full max-w-[500px] overflow-visible @min-[761px]/edition:max-w-none [&>g[data-city]]:cursor-pointer [&>g[data-city]:hover]:drop-shadow-[0_0_2px_var(--blue)]"
            viewBox={view ? '-4 -9 625 500' : '-60 -50 4120 2930'}
            aria-hidden="true"
          >
            <defs>
              <g id={markerId + '-up'}>
                <circle r={view ? 8 : 10} fill="transparent" />
                <rect
                  x="-6.6"
                  y="-6.6"
                  width="13.2"
                  height="13.2"
                  transform="rotate(45)"
                  fill="var(--blue)"
                  stroke="var(--paper)"
                  strokeWidth="1.7"
                />
              </g>
              <g id={markerId + '-down'}>
                <circle r={view ? 7 : 10} fill="transparent" />
                <circle r="5.6" fill="var(--decline)" stroke="var(--paper)" strokeWidth="1.45" />
              </g>
            </defs>
            {view ? (
              <Axes />
            ) : (
              <>
                <path d={FRAME_OUTLINE} fill="var(--land)" stroke="var(--edge)" strokeWidth={8} />
                <path d={DOTS_COUNTY_BORDERS} fill="none" stroke="var(--edge)" opacity=".52" strokeWidth={4} />
              </>
            )}
            {(active ? [...plotted, active] : plotted).map((r, index) => {
              const growing = total(r) > 0
              const last = index === towns.length
              const factor = 100 / (r.core + r.outer)
              const xx = view ? x(r.dc * factor) : r.x,
                yy = view ? y(r.dr * factor) : r.y
              const size = view ? 1 : 6.7
              return (
                <g
                  key={last ? 'choice' : r.id}
                  transform={`translate(${xx} ${yy}) scale(${size})`}
                  onClick={() => select(r)}
                  data-city={r.id}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== 'mouse') return
                    const box = e.currentTarget.ownerSVGElement!.parentElement!.getBoundingClientRect()
                    const marker = e.currentTarget.getBoundingClientRect()
                    setHover({
                      city: r,
                      left: Math.min(box.width - 102, Math.max(102, marker.x + marker.width / 2 - box.x)),
                      top: marker.top - box.top,
                    })
                  }}
                  onPointerLeave={() => setHover(undefined)}
                >
                  {last && <circle r="13" fill="none" stroke="currentColor" strokeWidth="1.8" />}
                  <use href={'#' + markerId + (growing ? '-up' : '-down')} />
                </g>
              )
            })}
          </svg>
          <div className={LEGEND + ' mt-3 justify-center'}>
            <span>
              <i className="inline-block size-[11px] shrink-0 rounded-full bg-(--decline)" />
              Scădere
            </span>
            <span>
              <i className="inline-block size-2.5 shrink-0 rotate-45 rounded-[1px] bg-(--blue)" />
              Creștere
            </span>
          </div>
          {view === 1 && (
            <p className={HINT + ' mx-auto mt-2'}>
              Ambele variații sunt raportate la populația teritoriului în 2021. Punctele deasupra diagonalei indică o creștere totală.
            </p>
          )}
        </div>
        <div className="min-w-0">
          <CityPicker cities={towns} select={select} />
          <div
            aria-live="polite"
            tabIndex={-1}
            className="cityReadout @min-[761px]/edition:min-h-30 [&_p]:max-w-[39ch] [&_p]:text-base [&_p]:text-muted-foreground @min-[381px]/edition:[&_p]:text-[17px] [&_b]:text-foreground"
          >
            {active ? (
              <>
                <div className="mb-2 flex items-center justify-between gap-2 text-xl font-semibold [&_a:hover]:underline [&_button]:p-2">
                  <a href={playUrl(url('play'), 'zona-' + active.id)}>{active.name} ↗</a>
                  <button type="button" aria-label="Închide detaliile orașului" onClick={() => select()}>
                    <X size={17} />
                  </button>
                </div>
                {(
                  [
                    ['Centru', active.dc],
                    ['Împrejurimi', active.dr],
                    ['Împreună', total(active)],
                  ] as const
                ).map(([k, n]) => (
                  <div key={k} className={DELTA + ' grid grid-cols-[minmax(94px,1fr)_1.25fr_minmax(65px,0.8fr)] py-1.5 last:font-semibold'}>
                    <span>{k}</span>
                    <span
                      aria-hidden="true"
                      className="relative h-[9px] before:absolute before:-inset-y-1 before:left-1/2 before:w-px before:bg-(--edge) [&_i]:absolute [&_i]:h-full [&_i]:bg-(--blue)"
                    >
                      <i
                        style={{
                          width: (50 * Math.abs(n)) / range + '%',
                          ...(n < 0 ? { right: '50%', background: 'var(--decline)' } : { left: '50%' }),
                        }}
                      />
                    </span>
                    <strong data-trend={trend(n)}>{signed(n)}</strong>
                  </div>
                ))}
              </>
            ) : (
              <p>
                În <b>{gainRing.length}</b> de teritorii a crescut populația din jurul orașului. Doar în <b>{offset.length}</b> dintre ele
                creșterea a compensat pierderea orașului central.
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="mt-5 border-t">
        {cases.map(([text, cities], i) => (
          <details key={text} name="metro-scenarios" className="group border-b">
            <summary className="flex min-h-12 list-none items-center gap-3 py-2 text-sm font-medium hover:text-primary sm:text-base">
              <strong
                className="w-9 shrink-0 text-right text-xl font-semibold tabular-nums"
                style={{ color: i < 2 ? 'var(--decline)' : 'var(--blue)' }}
              >
                {cities.length}
              </strong>
              {text}
              <ChevronDown size={16} aria-hidden className="ml-auto shrink-0 text-muted-foreground group-open:rotate-180" />
            </summary>
            <div className="max-h-64 overflow-y-auto overscroll-contain pb-2 sm:pl-12">
              <p className="sticky top-0 bg-background py-2 text-xs text-muted-foreground">
                Oraș central · schimbarea în întregul teritoriu, în persoane
              </p>
              <div className="grid gap-x-6 md:grid-cols-2 lg:grid-cols-3 [&_button]:flex [&_button]:min-h-10 [&_button]:items-center [&_button]:justify-between [&_button]:gap-2 [&_button]:rounded-md [&_button]:px-2 [&_button]:text-left [&_button]:text-sm [&_button:hover]:bg-muted [&_button:focus-visible]:bg-muted">
                {cities.map((r) => (
                  <button
                    type="button"
                    key={r.id}
                    onClick={(e) => {
                      select(r)
                      const group = e.currentTarget.closest('details')
                      if (group) group.open = false
                      const result = e.currentTarget.closest('figure')?.querySelector<HTMLElement>('.cityReadout')
                      result?.focus({ preventScroll: true })
                      result?.scrollIntoView({ block: 'center' })
                    }}
                  >
                    <span>{r.name}</span>
                    <span className="tabular-nums" data-trend={trend(total(r))}>
                      {signed(total(r))}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </details>
        ))}
      </div>
    </Plate>
  )
}
