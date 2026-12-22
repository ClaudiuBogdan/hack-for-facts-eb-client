import { captions } from '../captions'
import { ANNOTATION, DELTA, HINT, LEGEND, RATIO, SMALL } from './theme'
import { useState } from 'react'
import { House, School, Building2 } from 'lucide-react'
import { number, changeCell, signed, trend } from '../../findings/national-values'
import { Plate, Choice } from './plate'
import { percent, cssPct, playUrl } from './format'
import data from './data.json'
import { useStudyLinks } from '../links'

const { employment: e, village: v, schools, access: a, finance: f } = data
const steps = [
  ['Au pierdut rezidenți', e.decline],
  ['Dintre ele, au avut mai mulți salariați', e.staff],
  ['Au avut și mai multe locuințe', e.both],
] as const
export function Economy() {
  return (
    <Plate
      title={captions.economie.title}
      intro={
        <>
          Între 2011 și 2021, populația rezidentă a scăzut în {number(e.decline)} dintre cele {number(e.total)} de comune, orașe și
          municipii. În câte dintre ele au crescut și numărul de locuințe, și cel al salariaților?
        </>
      }
      sources={['R11', 'R21', 'LOC101B', 'FOM104D', 'SCL103D']}
      columns={['Etape succesive', 'Localități']}
      rows={[['Toate unitățile', e.total], ...steps.map(([s, n]) => [s, n]), ['Dintre ultimele, cele cu mai puțini elevi', e.fewer]]}
      note={captions.economie.note}
    >
      <div
        className={
          SMALL +
          ' grid gap-3.5 tabular-nums [&_b]:font-medium [&_span]:relative [&_span]:mt-2 [&_span]:mb-2.5 [&_span]:flex [&_span]:h-10 [&_span]:bg-(--fog) [&_i]:bg-(--blue) [&>div:first-child_i]:bg-(--decline) [&_strong]:absolute [&_strong]:left-3.5 [&_strong]:self-center [&_strong]:text-xl [&_strong]:text-background'
        }
      >
        {steps.map(([s, n], i) => (
          <div key={s}>
            <b>{s}</b>
            <span>
              <i style={{ width: cssPct((n / e.decline) * 100) }} />
              <strong>{number(n)}</strong>
            </span>
            {i === 2 && <small>{percent((n / e.decline) * 100)} dintre localitățile care au pierdut rezidenți</small>}
          </div>
        ))}
      </div>
      <div className={ANNOTATION + ' flex items-center gap-4 [&_svg]:shrink-0 [&_svg]:text-(--blue)'}>
        <School aria-hidden />
        <p>
          În{' '}
          <b>
            {number(e.fewer)} dintre aceste {number(e.both)} de localități
          </b>
          , școlile primare și gimnaziale aveau mai puțini elevi în 2021–2022 decât în 2014–2015.
        </p>
      </div>
    </Plate>
  )
}

export function Villages() {
  const series = [
    ['Cel mult 30 de minute', v.a_p11, v.a_p21],
    ['Peste 30 de minute', v.b_p11, v.b_p21],
  ] as const
  return (
    <Plate
      title={captions.sate.title}
      intro={
        <>În {v.n} de comune am putut compara satele aflate la cel mult 30 de minute cu mașina de un oraș cu cele aflate mai departe.</>
      }
      sources={['R11', 'R21', 'OSM']}
      columns={['Timp estimat', '2011', '2021', 'Variație']}
      rows={series.map(([s, b, n]) => [s, b, n, changeCell(n - b, percent((n / b - 1) * 100, 2))])}
      note={captions.sate.note}
    >
      <div
        className={
          SMALL +
          ' grid grid-cols-2 items-center gap-[clamp(20px,5cqw,70px)] [&>div]:border-t-2 [&>div]:border-current [&>div]:pt-4.5 [&_strong]:text-[clamp(42px,6cqw,72px)] [&_strong]:font-[630] [&_strong]:tracking-[-0.05em] [&>div>svg]:mt-4 [&>div>svg]:w-full'
        }
      >
        {series.map(([s, b, n]) => (
          <div key={s} data-trend={trend(n - b)}>
            <div className="flex items-center justify-between gap-1 text-[clamp(14px,1.8cqw,20px)] font-medium text-foreground @min-[761px]/edition:gap-2.5 [&_span]:mr-auto [&_svg]:shrink-0 @max-[761px]/edition:[&_svg]:w-4 @max-[761px]/edition:[&_svg:last-child]:hidden @max-[761px]/edition:[&_span]:min-h-[3em]">
              <House />
              <span>{s}</span>
              <Building2 />
            </div>
            <strong>{percent((n / b - 1) * 100)}</strong>
            <small>
              {number(b)} locuitori în 2011 → {number(n)} în 2021
            </small>
            <svg viewBox="0 0 300 67" aria-hidden="true">
              <path fill="currentColor" opacity=".13" d={`M5 8L295 ${8 + (1 - n / b) * 490}V66H5Z`} />
              <path d={`M5 8L295 ${8 + (1 - n / b) * 490}`} stroke="currentColor" strokeWidth="2" />
              <circle cx="5" cy="8" r="4" fill="currentColor" />
              <circle cx="295" cy={8 + (1 - n / b) * 490} r="5" fill="currentColor" />
            </svg>
          </div>
        ))}
      </div>
      <p className={ANNOTATION}>
        Există și excepții. În{' '}
        <b>
          {v.reverse} dintre cele {v.n} de comune
        </b>
        , grupul satelor mai îndepărtate a avut o evoluție procentuală mai bună.
      </p>
    </Plate>
  )
}

const places = [...schools].sort((a, b) => a.students - b.students)
const down = places.filter((r) => r.students < 0)
export function Schools() {
  const [active, pick] = useState(0)
  const r = places[active]
  const { url } = useStudyLinks()
  return (
    <Plate
      title={captions.scoli.title}
      intro={
        <>
          În {places.length} de comune, fondul de locuințe a crescut cu cel puțin 10% între 2021 și 2025. În toate au fost înregistrați mai
          mulți copii de 6–14 ani. În {down.length} dintre ele, școlile primare și gimnaziale aveau însă mai puțini elevi.
        </>
      }
      sources={['LOC101B', 'POP107D', 'SCL103D']}
      columns={['Comună', 'Locuințe', 'Copii', 'Elevi']}
      rows={places.map((c) => [c.name + ', ' + c.county, changeCell(c.homes), changeCell(c.children), changeCell(c.students)])}
      note={captions.scoli.note}
    >
      <div className="grid items-center gap-4 @min-[761px]/edition:grid-cols-[1.4fr_1fr] @min-[761px]/edition:gap-[5cqw]">
        <div>
          <div className="mb-5 grid grid-cols-10 @min-[381px]/edition:gap-0.5 @min-[761px]/edition:gap-1">
            {places.map((c, i) => (
              <button
                type="button"
                key={c.id}
                aria-label={c.name + ', ' + c.county}
                aria-pressed={i === active}
                onClick={() => pick(i)}
                onFocus={() => pick(i)}
                data-down={c.students < 0}
                className="rounded p-0.5 text-(--blue) hover:bg-(--land) hover:outline-2 aria-pressed:bg-(--land) aria-pressed:outline-2 data-[down=true]:text-(--decline) motion-safe:hover:-translate-y-0.5 @min-[761px]/edition:p-0.75"
              >
                <svg viewBox="0 0 28 26" aria-hidden="true">
                  <path fill="currentColor" d="M1 12 14 2l13 10v12H1z" />
                  <path stroke="var(--paper)" strokeWidth="2" fill="none" d={c.students < 0 ? 'M9 15h10' : 'M9 15h10m-5-5v10'} />
                </svg>
              </button>
            ))}
          </div>
          <div className={LEGEND}>
            <span>
              <i className="inline-block size-[11px] shrink-0 rounded-full bg-(--decline)" />
              {down.length} cu mai puțini elevi
            </span>
            <span>
              <i className="inline-block size-2.5 shrink-0 rotate-45 rounded-[1px] bg-(--blue)" />
              {places.length - down.length} cu mai mulți
            </span>
          </div>
        </div>
        <div className={SMALL + ' bg-(--land) p-5 @min-[761px]/edition:p-6'} aria-live="polite">
          <small>Alege o comună</small>
          <a
            className="mt-1.5 mb-4 block text-[clamp(20px,2.4cqw,28px)] leading-tight font-semibold text-(--ink) hover:underline"
            href={playUrl(url('play'), r.id)}
          >
            {r.name}, {r.county} ↗
          </a>
          {(
            [
              ['Locuințe', r.homes],
              ['Copii cu domiciliul aici', r.children],
              ['Elevi în școlile locale', r.students],
            ] as const
          ).map(([s, n]) => (
            <div key={s} className={DELTA + ' flex justify-between py-1.5'}>
              <span>{s}</span>
              <strong data-trend={trend(n)}>{signed(n)}</strong>
            </div>
          ))}
        </div>
      </div>
    </Plate>
  )
}

export function Hospitals() {
  const near = a.close - a.hospital - a.missing
  const groups = [
    ['Spital la cel mult 30 min', near],
    ['Spital la peste 30 min', a.hospital],
    ['Date insuficiente', a.missing],
  ] as const
  return (
    <Plate
      title={captions.spitale.title}
      intro={
        <>
          În {a.close} din cele {a.n} de comune mici analizate, majoritatea locuitorilor ar putea ajunge cu mașina la un oraș în cel mult 30
          de minute. Am repetat calculul pentru spitale.
        </>
      }
      sources={['POP107D', 'R21', 'OSM', 'GISCO', 'MS']}
      columns={['Acces estimat', 'Comune']}
      rows={[['Oraș la cel mult 30 min', a.close], ...groups.map(([s, n]) => [s, n])]}
      note={captions.spitale.note}
    >
      <div className="grid items-center gap-4 @min-[761px]/edition:grid-cols-[0.9fr_1.1fr] @min-[761px]/edition:gap-[5cqw]">
        <div>
          <div
            className={
              RATIO +
              ' mt-3 mb-4.5 text-(--blue) [&+p]:text-[clamp(18px,2.3cqw,24px)] [&+p]:leading-[1.3] [&+p]:tracking-tight [&+p]:text-pretty'
            }
          >
            {a.hospital}
            <span>din {a.close}</span>
          </div>
          <p>de comune au totuși majoritatea locuitorilor la peste o jumătate de oră de un spital.</p>
        </div>
        <div className="tabular-nums [&_b]:font-medium [&>div>span]:flex [&>div>span]:items-baseline [&>div>span]:justify-between [&>div>span]:gap-2.5">
          {groups.map(([s, n], i) => (
            <div key={s}>
              <span>
                <b>{s}</b>
                <strong>{n}</strong>
              </span>
              <div className="mt-2.5 mb-5 flex h-4 w-full bg-(--fog)">
                <span
                  style={{
                    width: cssPct((100 * n) / a.close),
                    background: ['var(--blue)', 'var(--blue)', 'var(--edge)'][i],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Plate>
  )
}

export function Finance() {
  const [step, choose] = useState(2)
  const pass = [f.groups, f.above, f.covered]
  const labels = ['Grupări simulate', 'Cu cel puțin 2.500 de persoane', 'Acoperă și plățile analizate']
  return (
    <Plate
      title={captions.finante.title}
      intro={
        <>
          Dintre cele {f.groups} de grupări simulate de Funky Citizens, {f.above} ating pragul de 2.500 de locuitori. În câte ar acoperi
          veniturile proprii plățile de personal, bunuri și servicii?
        </>
      }
      sources={['FC', 'POP107D', 'FXB', 'NOTE']}
      columns={['Criteriu cumulativ', 'Grupări']}
      rows={pass.map((n, i) => [labels[i], n])}
      note={captions.finante.note}
    >
      <Choice label="Criterii cumulative" options={['Populație', 'Populație și venituri']} active={step - 1} set={(i) => choose(i + 1)} />
      <div className="mt-6 grid items-center gap-4 @min-[761px]/edition:grid-cols-[0.9fr_1.1fr] @min-[761px]/edition:gap-[5cqw] @max-[761px]/edition:[&>div:last-child]:row-start-1">
        <div
          className="grid w-full max-w-[300px] grid-cols-19 justify-self-center gap-[clamp(3px,0.5cqw,6px)] @min-[761px]/edition:max-w-[380px] [&_i]:aspect-square [&_i]:rounded-[18%] motion-safe:[&_i]:transition-colors"
          aria-hidden="true"
        >
          {Array.from({ length: f.groups }, (_, i) => (
            <i
              key={i}
              style={{
                background: i < pass[step] ? 'var(--blue)' : i < f.above ? 'var(--light)' : 'var(--fog)',
                transitionDelay: (i % 19) * 8 + 'ms',
              }}
            />
          ))}
        </div>
        <div role="status">
          <div
            className={
              RATIO +
              ' mt-3 mb-4.5 text-(--blue) [&+p]:text-[clamp(18px,2.3cqw,24px)] [&+p]:leading-[1.3] [&+p]:tracking-tight [&+p]:text-pretty'
            }
          >
            {pass[step]}
            <span>din {pass[step - 1]}</span>
          </div>
          <p>{step === 1 ? 'ating pragul de 2.500 de persoane.' : 'ar acoperi aceste plăți din venituri proprii.'}</p>
          <p className={HINT + ' my-3'}>
            Un pătrat reprezintă o grupare. Cele {f.groups - f.above} gri rămân sub prag.
            {step === 2 && ' Cele bleu trec doar testul populației.'}
          </p>
        </div>
      </div>
    </Plate>
  )
}

export function Pairs() {
  const other = a.n - a.pair - a.alone
  const groups = [
    ['Ar atinge pragul cu altă comună mică', a.pair],
    ['L-ar atinge doar cu un vecin mai mare', other],
    ['Nu l-ar atinge cu niciun vecin luat separat', a.alone],
  ] as const
  return (
    <Plate
      title={captions.vecini.title}
      intro={
        <>
          Pentru fiecare dintre cele {a.n} de comune cu cel mult 1.500 de persoane după domiciliu la 1 ianuarie 2025, am verificat vecinii
          din același județ.
        </>
      }
      sources={['POP107D', 'BORDERS']}
      columns={['Situație', 'Comune']}
      rows={groups.map(([s, n]) => [s, n])}
      note={captions.vecini.note}
    >
      <div className="mt-3 mb-7 flex h-12 w-full gap-0.5 bg-(--fog)">
        {groups.map(([s, n], i) => (
          <span
            key={s}
            style={{
              width: cssPct((n / a.n) * 100),
              background: ['var(--blue)', 'var(--middle)', 'var(--edge)'][i],
            }}
          />
        ))}
      </div>
      {groups.map(([s, n], i) => (
        <div className={DELTA + ' flex justify-between py-3 [&_strong]:text-[1.35em]'} key={s}>
          <i
            className="inline-block size-[11px] shrink-0 rounded-full bg-(--blue)"
            style={{
              background: ['var(--blue)', 'var(--middle)', 'var(--edge)'][i],
            }}
          />
          <span>{s}</span>
          <strong>{n}</strong>
        </div>
      ))}
    </Plate>
  )
}
