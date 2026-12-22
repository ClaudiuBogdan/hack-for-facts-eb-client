import { captions, spike } from '../captions'
import { ANNOTATION, LEGEND, SMALL } from './theme'
import { useState } from 'react'
import { number, changeCell, signed, trend } from '../../findings/national-values'
import { Choice, Plate } from './plate'
import { percent, cssPct } from './format'
import data from './data.json'

const { census, rural } = data
const directions = data.directions.map((r) => ({
  ...r,
  balance: r.inward - r.outward,
}))
const flowRows = directions.map((r) => [String(r.year), r.inward, r.outward, changeCell(r.balance)])
const migrationPeak = Math.max(...directions.map((r) => Math.abs(r.balance)))
const urbanKids = data.kids.filter((r) => r.area === 'urban').sort((a, b) => a.year - b.year)
const children = urbanKids.map((r) => ({
  year: r.year,
  urban: r.n,
  rural: data.kids.find((v) => v.year === r.year && v.area === 'rural')!.n,
}))
export function History() {
  const [active, pick] = useState(2)
  const peak = Math.max(...census.map((r) => r.total))
  const r = census[active]
  return (
    <Plate
      title={captions.history.title}
      intro={
        <>
          Între recensămintele din 1966 și 1992, România a câștigat {number(peak - census[0].total)} de locuitori. Până în 2021 a pierdut{' '}
          {number(peak - census[5].total)}.
        </>
      }
      sources={['R101']}
      columns={['Recensământ', 'Total', 'Urban', 'Rural']}
      rows={census.map((c) => [String(c.year), c.total, c.urban, c.rural])}
      note={captions.history.note}
    >
      <div className="mb-5 flex h-[clamp(225px,28cqw,310px)] gap-[3%] tabular-nums [&_button]:flex [&_button]:flex-1 [&_button]:flex-col [&_button]:items-center [&_button]:justify-end [&_button]:gap-2 [&_button]:text-[clamp(11px,1.6cqw,18px)] [&_b]:font-medium [&_button[aria-pressed=true]_b]:font-bold [&_button[aria-pressed=true]_b]:text-(--blue)">
        {census.map((c, i) => (
          <button className="group" type="button" aria-pressed={i === active} key={c.year} onClick={() => pick(i)}>
            <span
              className="relative flex w-full flex-col group-hover:outline-2 group-aria-pressed:outline-2 outline-offset-3 outline-(--ink) [&_strong]:absolute [&_strong]:bottom-[calc(100%+5px)] [&_strong]:w-full [&_strong]:font-[550] [&_strong]:tracking-tight [&_span:first-of-type]:border-b-2 [&_span:first-of-type]:border-background [&_span:first-of-type]:bg-(--middle) [&_span:last-child]:bg-(--blue)"
              style={{ height: cssPct((83 * c.total) / peak) }}
            >
              <strong>{(c.total / 1e6).toFixed(2).replace('.', ',')}</strong>
              <span style={{ height: cssPct((100 * c.rural) / c.total) }} />
              <span style={{ height: cssPct((100 * c.urban) / c.total) }} />
            </span>
            <b>{c.year}</b>
          </button>
        ))}
      </div>
      <div className={LEGEND}>
        <span>Populație în milioane</span>
        <span>
          <i className="inline-block size-[11px] shrink-0 rounded-full bg-(--blue)" />
          Urban
        </span>
        <span>
          <i className="inline-block size-[11px] shrink-0 rounded-full bg-(--middle)" />
          Rural
        </span>
      </div>
      <p role="status" className={ANNOTATION}>
        <strong>{r.year}</strong> · {number(r.total)} locuitori, dintre care {percent((100 * r.urban) / r.total)} în mediul urban și{' '}
        {percent((100 * r.rural) / r.total)} în cel rural.
      </p>
    </Plate>
  )
}

export function Children() {
  const [active, pick] = useState(4)
  const r = children[active]
  const top = (n: number) => (100 * (1600000 - n)) / 200000
  const points = (key: 'rural' | 'urban') => children.map((c, i) => [i * 25, top(c[key])].join(',')).join(' ')
  return (
    <Plate
      title={captions.copii.title}
      intro={
        <>
          Între 2022 și 2026, numărul copiilor sub 15 ani a scăzut în ambele medii. În orașe a scăzut cu{' '}
          {number(children[0].urban - children[4].urban)}, iar în comune cu {number(children[0].rural - children[4].rural)}.
        </>
      }
      columns={['1 ianuarie', 'Urban', 'Rural', 'Rural minus urban']}
      rows={children.map((c) => [String(c.year), c.urban, c.rural, changeCell(c.rural - c.urban)])}
      sources={['POP105A']}
      note={captions.copii.note}
    >
      <div className={LEGEND}>
        <span>
          <i className="inline-block size-[11px] shrink-0 rounded-full bg-(--blue)" />
          Urban
        </span>
        <span>
          <i className="inline-block size-2.5 shrink-0 rotate-45 rounded-[1px] bg-(--middle)" />
          Rural
        </span>
        <span>Milioane de copii</span>
      </div>
      <div className="relative mt-10 mr-5 mb-15 ml-10 h-[clamp(190px,24cqw,270px)] text-xs @min-[381px]/edition:mr-7 @min-[381px]/edition:ml-14 @min-[381px]/edition:text-sm [&_svg]:absolute [&_svg]:inset-0 [&_svg]:size-full [&_svg]:fill-none [&_svg]:stroke-3 [&_i]:absolute [&_i]:left-1/2 [&_i]:-mt-[5px] [&_i]:-ml-[5px] [&_i]:outline-2 [&_i]:outline-background [&_b]:absolute [&_b]:top-[calc(100%+13px)] [&_b]:left-1/2 [&_b]:-translate-x-1/2 [&_b]:font-medium">
        {[1.6, 1.55, 1.5, 1.45, 1.4].map((n, i) => (
          <div
            className="absolute w-full border-t border-dashed text-muted-foreground [&_span]:absolute [&_span]:right-[calc(100%+12px)] [&_span]:-translate-y-1/2"
            key={n}
            style={{ top: i * 25 + '%' }}
          >
            <span>{n.toFixed(2).replace('.', ',')}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={points('urban')} stroke="var(--blue)" vectorEffect="non-scaling-stroke" />
          <polyline points={points('rural')} stroke="var(--middle)" strokeDasharray="9 4" vectorEffect="non-scaling-stroke" />
        </svg>
        {children.map((c, i) => (
          <button
            className="absolute top-0 h-full w-[min(14%,50px)] -translate-x-1/2 hover:bg-primary/5 aria-pressed:bg-primary/5 aria-pressed:[&_b]:text-(--blue) aria-pressed:[&_b]:font-bold aria-pressed:[&_i]:ring-4 aria-pressed:[&_i]:ring-primary/20"
            type="button"
            key={c.year}
            style={{ left: i * 25 + '%' }}
            onClick={() => pick(i)}
            aria-pressed={active === i}
          >
            <i className="inline-block size-[11px] shrink-0 rounded-full bg-(--blue)" style={{ top: cssPct(top(c.urban)) }} />
            <i className="inline-block size-2.5 shrink-0 rotate-45 rounded-[1px] bg-(--middle)" style={{ top: cssPct(top(c.rural)) }} />
            <b>{c.year}</b>
          </button>
        ))}
      </div>
      <p className={ANNOTATION} role="status">
        <strong>{r.year}</strong> · {number(r.urban)} în urban și {number(r.rural)} în rural. În mediul{' '}
        {r.urban > r.rural ? 'urban' : 'rural'} trăiau cu {number(Math.abs(r.urban - r.rural))} mai mulți copii.
      </p>
    </Plate>
  )
}
export function Directions() {
  const [year, pick] = useState(1997)
  const active = directions.find((r) => r.year === year)!
  const net = active.balance
  return (
    <Plate
      title={captions.moves.title}
      intro={captions.moves.intro}
      sources={['CIDE', 'POP311A', 'DECREE_1989']}
      columns={['An', 'Spre orașe', 'Spre comune', 'Sold urban (spre orașe minus spre comune)']}
      rows={flowRows}
      note={captions.moves.note}
    >
      <div className={LEGEND}>
        <span>
          <i className="inline-block size-2.5 shrink-0 rotate-45 rounded-[1px] bg-(--blue)" />
          Câștig net pentru orașe
        </span>
        <span>
          <i className="inline-block size-[11px] shrink-0 rounded-full bg-(--decline)" />
          Pierdere netă pentru orașe
        </span>
      </div>
      <div className="moveChart relative mx-3 mt-4.5 mb-8 flex h-[260px] before:absolute before:top-3/4 before:h-px before:w-full before:bg-(--edge)">
        {directions.map((r) => {
          const n = r.balance
          return (
            <button
              type="button"
              key={r.year}
              className={
                year === r.year
                  ? 'relative flex-1 bg-(--fog) ring-1 ring-(--edge) after:absolute after:top-3/4 after:left-1/2 after:size-2 after:-translate-1/2 after:rounded-full after:border-2 after:border-(--ink) after:bg-background [&_span]:font-bold [&_span]:text-(--blue)'
                  : 'relative flex-1'
              }
              aria-label={r.year + ' · sold urban ' + signed(n)}
              tabIndex={-1}
              aria-pressed={r.year === year}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') pick(r.year)
              }}
              onClick={() => pick(r.year)}
            >
              <i
                className="absolute inset-x-[8%] min-h-px bg-(--blue)"
                style={{
                  height: cssPct((72 * Math.abs(n)) / migrationPeak, 3),
                  ...(n > 0 ? { bottom: '25%' } : { top: '75%', background: 'var(--decline)' }),
                }}
              />
              {[1968, 1980, 1990, 1997, 2010, 2025].includes(r.year) && (
                <span
                  className={
                    'absolute top-[calc(100%+3px)] left-1/2 -translate-x-1/2 text-[clamp(11px,1.45cqw,15px)]' +
                    (r.year === 1980 ? ' hidden @min-[381px]/edition:block' : '')
                  }
                >
                  {r.year}
                </span>
              )}
            </button>
          )
        })}
        <b className="pointer-events-none absolute top-0 left-[43%] max-w-1/2 bg-background px-1.5 py-0.5 text-[clamp(12px,1.5cqw,16px)] leading-tight font-semibold text-(--blue) @min-[761px]/edition:max-w-none">
          1990 · +{number(migrationPeak)} spre orașe
        </b>
      </div>
      <input
        className="h-8 w-full cursor-pointer accent-(--blue)"
        type="range"
        min={directions[0].year}
        max={directions[directions.length - 1].year}
        value={year}
        aria-valuetext={year + ' · sold urban ' + signed(net)}
        aria-label="Anul schimbărilor de domiciliu"
        onChange={(e) => pick(Number(e.target.value))}
      />
      <div className={ANNOTATION} role="status">
        <p>
          <strong>{year}</strong> · {number(active.outward)} spre comune și {number(active.inward)} spre orașe. Cu {number(Math.abs(net))}{' '}
          mai multe spre {net > 0 ? 'orașe' : 'comune'}.
        </p>
        {year === 1990 && (
          <div className="mt-3 max-w-prose space-y-2 text-base">
            <strong className="block">{spike.title}</strong>
            {spike.paragraphs.map((text) => <p key={text}>{text}</p>)}
          </div>
        )}
      </div>
    </Plate>
  )
}
export function Rural() {
  const [mode, set] = useState(0)
  return (
    <Plate
      title={captions.rural.title}
      intro={
        <>
          Între recensămintele din 2011 și 2021, creșterea din {number(rural[0].gain)} comune a depășit pierderile din alte{' '}
          {number(rural[0].lost)}. Dincolo de limitele metropolitane, peste opt din zece comune au pierdut locuitori.
        </>
      }
      sources={['R11', 'R21', 'LAW']}
      columns={['Comune', 'Total', 'Au crescut', 'Au scăzut', 'Neschimbate', 'Variația populației']}
      rows={rural.map((r, i) => [i ? 'În afară' : 'În interior', r.n, r.gain, r.lost, r.n - r.gain - r.lost, changeCell(r.change)])}
      note={captions.rural.note}
    >
      <Choice active={mode} set={set} label="Ce comparăm?" options={['Locuitori', 'Comune']} />
      {rural.map((r, i) => (
        <div className={SMALL + ' my-6'} key={r.n}>
          <div className="flex items-baseline justify-between gap-2.5 tabular-nums [&_b]:font-medium [&_strong]:text-[clamp(20px,3cqw,34px)] [&_strong]:leading-none [&_strong]:tracking-tight">
            <b>{i ? 'În afara teritoriilor' : 'În teritorii metropolitane'}</b>
            <strong data-trend={mode ? 'down' : trend(r.change)}>{mode ? percent((100 * r.lost) / r.n) : signed(r.change)}</strong>
          </div>
          {mode ? (
            <div className="relative my-2.5 flex h-6 w-full bg-(--fog) [&_span]:bg-(--blue)">
              <span
                style={{
                  width: cssPct((100 * r.lost) / r.n),
                  background: 'var(--decline)',
                }}
              />
              <span style={{ width: cssPct((100 * r.gain) / r.n) }} />
            </div>
          ) : (
            <div className="relative my-2.5 flex h-6 w-full bg-(--fog) before:absolute before:-inset-y-1.5 before:left-1/2 before:w-px before:bg-(--edge) [&_i]:absolute [&_i]:h-full [&_i]:bg-(--blue)">
              <i
                style={{
                  width: cssPct((50 * Math.abs(r.change)) / 400000),
                  ...(r.change < 0 ? { right: '50%', background: 'var(--decline)' } : { left: '50%' }),
                }}
              />
            </div>
          )}
          <small>
            {mode ? (
              <>
                {number(r.lost)} din {number(r.n)} comune au pierdut locuitori
              </>
            ) : (
              <>
                {number(r.base)} în 2011 → {number(r.base + r.change)} în 2021
              </>
            )}
          </small>
        </div>
      ))}
      <div className={LEGEND}>
        <span>
          <i className="inline-block size-[11px] shrink-0 rounded-full bg-(--decline)" />
          Scădere
        </span>
        <span>
          <i className="inline-block size-2.5 shrink-0 rotate-45 rounded-[1px] bg-(--blue)" />
          Creștere
        </span>
        {mode === 1 && <span>Gri · fără schimbare</span>}
      </div>
    </Plate>
  )
}
