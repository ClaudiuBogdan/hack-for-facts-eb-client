import { useState } from 'react'
import { Autocomplete } from '@base-ui/react/autocomplete'
import { ChevronDown, RotateCcw, Search, X } from 'lucide-react'
import { UAT_MAP_GEOMETRY as geo } from '@/components/maps/uat/uat-map-geometry'
import { useIsMobile } from '@/hooks/use-mobile'
import { number, signed } from '../../findings/national-values'
import { captions } from '../captions'
import { norm } from '../normalize'
import { percent } from './format'
import values from './localities.json'
import { Plate } from './plate'
import { PALETTE } from './theme'

// One search for a central city or a surrounding commune, the two boundaries side by side as the
// switch itself, dated indicator tabs, and a way back to the example the text describes.

type Place = readonly [name: string, county: string, jan21: number, jan22: number, jan26: number, dec21: number, dec25: number, built25: number | null]
type Area = { readonly law: readonly string[]; readonly fua: readonly string[] | null }
const places = values.places as unknown as Record<string, Place>
const groups: Record<string, Area> = values.groups
const indices = new Map(geo.siruta.map((id, i) => [id, i]))
const byName = (a: string, b: string) => places[a][0].localeCompare(places[b][0], 'ro')
const metrics = [
  { name: 'Domiciliu', span: '5 ani', start: 2, end: 4, from: 'ian. 2021', to: 'ian. 2026', unit: 'persoane', one: 'persoană' },
  { name: 'Domiciliu', span: '4 ani', start: 3, end: 4, from: 'ian. 2022', to: 'ian. 2026', unit: 'persoane', one: 'persoană' },
  { name: 'Locuințe', span: '4 ani', start: 5, end: 6, from: 'dec. 2021', to: 'dec. 2025', unit: 'locuințe', one: 'locuință' },
] as const
const boundaries = ['Legea 246/2022', 'Eurostat 2021'] as const
const EXAMPLE = { city: '130534', functional: false, metric: 0 }
const caption = captions.localitati
const columns = ['Comună · județ', 'Domiciliu, ian. 2022', 'Domiciliu, ian. 2026',
  'Locuințe, dec. 2021', 'Locuințe, dec. 2025', 'Terminate 2022–2025']
const LIST = 8

// Romanian needs "de" after 20 and above, except where the last two digits are 01–19.
const withDe = (n: number) => n >= 20 && (n % 100 === 0 || n % 100 >= 20)
const count = (n: number, one: string, many: string) => (n === 1 ? '1 ' + one : number(n) + (withDe(n) ? ' de ' : ' ') + many)
const amount = (n: number, one: string, many: string) => {
  const size = Math.abs(n)
  return signed(n) + (withDe(size) ? ' de ' : ' ') + (size === 1 ? one : many)
}
const tone = (delta: number) => (delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat')
const fill = { up: 'var(--blue)', down: 'var(--decline)', flat: 'hsl(var(--muted-foreground) / 0.45)' } as const
const ink = { up: 'text-(--blue)', down: 'text-(--decline)', flat: 'text-muted-foreground' } as const

// Every surrounding commune is searchable and opens its central city. A few belong to two.
type Hit = { readonly key: string; readonly id: string; readonly city: string; readonly name: string; readonly hint: string }
const hits: Hit[] = Object.keys(groups).sort(byName).flatMap((city) => [
  { key: city, id: city, city, name: places[city][0], hint: 'oraș central' },
  ...[...new Set([...groups[city].law, ...(groups[city].fua ?? [])])].map((id) => ({
    key: city + '-' + id, id, city, name: places[id][0], hint: 'lângă ' + places[city][0],
  })),
])
const searchKey = (name: string) => norm(name).replace(/[- ]+/g, ' ')
function matching(term: string) {
  if (!term) return hits.filter((hit) => hit.id === hit.city)
  const first: Hit[] = []
  const later: Hit[] = []
  for (const hit of hits) {
    const key = searchKey(hit.name)
    if (key.startsWith(term) && hit.id === hit.city) first.unshift(hit)
    else if (key.startsWith(term)) first.push(hit)
    else if (key.includes(term)) later.push(hit)
  }
  return first.concat(later).slice(0, 40)
}

// The geometry uses absolute M and relative l. Fit all parts, including exclaves.
function viewBox(ids: readonly string[]) {
  let left = geo.width, top = geo.height, right = 0, bottom = 0
  for (const id of ids) {
    for (const part of geo.paths[indices.get(id)!].split('M').slice(1)) {
      const coords = part.match(/-?\d+/g)!.map(Number)
      let x = 0, y = 0
      for (let i = 0; i < coords.length; i += 2) {
        x += coords[i]
        y += coords[i + 1]
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
      }
    }
  }
  const pad = Math.max(right - left, bottom - top) / 20
  return [left - pad, top - pad, right - left + 2 * pad, bottom - top + 2 * pad].join(' ')
}

function PlaceSearch({ city, pick }: { readonly city: string; readonly pick: (hit: Hit) => void }) {
  const mobile = useIsMobile()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const items = matching(searchKey(query))
  return (
    <Autocomplete.Root
      items={items}
      itemToStringValue={(hit: Hit) => hit.name}
      filter={null}
      value={query}
      open={open}
      autoHighlight
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
      onValueChange={(v, event) => {
        if (event.reason !== 'item-press') setQuery(v)
      }}
    >
      <label className="block max-w-md">
        <span className="mb-1.5 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">Orașul central</span>
        <Autocomplete.InputGroup className="flex min-h-12 items-center gap-2 rounded-lg border border-input bg-card px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10">
          <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <Autocomplete.Input
            aria-label={'Orașul central: ' + places[city][0] + '. Caută alt oraș sau o comună din jur'}
            placeholder={places[city][0]}
            onFocus={() => setOpen(true)}
            className="h-12 min-w-0 flex-1 bg-transparent text-base font-semibold text-foreground placeholder:text-foreground focus:placeholder:font-normal focus:placeholder:text-muted-foreground focus-visible:!outline-none"
          />
          {query ? (
            <Autocomplete.Clear aria-label="Șterge căutarea" className="grid size-9 place-items-center rounded hover:bg-muted">
              <X className="size-4" />
            </Autocomplete.Clear>
          ) : (
            <Autocomplete.Trigger aria-label="Lista orașelor" className="grid size-9 place-items-center rounded text-muted-foreground hover:bg-muted">
              <ChevronDown className={open ? 'size-4 rotate-180' : 'size-4'} />
            </Autocomplete.Trigger>
          )}
        </Autocomplete.InputGroup>
        <span className="mt-1.5 block text-xs text-muted-foreground">Poți căuta și o comună din jur, de exemplu Florești sau Șelimbăr.</span>
      </label>
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={5} align="start" className="z-50"
          collisionPadding={{ top: 64, bottom: mobile ? 88 : 12, left: 8, right: 8 }}>
          <Autocomplete.Popup className={PALETTE + ' flex max-h-[min(22rem,var(--available-height))] w-[var(--anchor-width)] max-w-[var(--available-width)] flex-col overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-md'}>
            <Autocomplete.List aria-label="Orașe și comune din jur" className="min-h-0 overflow-y-auto overscroll-contain p-1">
              {!items.length && (
                <p role="status" className="px-3 py-4 text-sm text-muted-foreground">
                  Niciun rezultat. Lista cuprinde cele 100 de orașe centrale și localitățile din jurul lor.
                </p>
              )}
              <Autocomplete.Collection>
                {(hit: Hit) => (
                  <Autocomplete.Item key={hit.key} value={hit}
                    onClick={() => {
                      pick(hit)
                      setQuery('')
                      setOpen(false)
                    }}
                    className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-[15px] outline-hidden select-none data-highlighted:bg-primary/10 data-highlighted:text-primary">
                    <span className="font-medium">{hit.name}</span>
                    <span className="text-right text-xs text-muted-foreground">{hit.hint}</span>
                  </Autocomplete.Item>
                )}
              </Autocomplete.Collection>
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}

export function Localities() {
  const [city, setCity] = useState(EXAMPLE.city)
  const [functional, setFunctional] = useState(EXAMPLE.functional)
  const [metric, setMetric] = useState(EXAMPLE.metric)
  const [selected, select] = useState('')
  const [all, setAll] = useState(false)
  const group = groups[city]
  const ids = (functional && group.fua) || group.law
  const m = metrics[metric]
  const diff = (id: string) => places[id][m.end] - places[id][m.start]
  const total = (list: readonly string[]) => list.reduce((n, id) => n + diff(id), 0)
  const order = [...ids].sort((a, b) => diff(b) - diff(a) || byName(a, b))
  const active = ids.includes(selected) ? selected : order[0]
  const place = places[active]
  const up = ids.filter((id) => diff(id) > 0).length
  const down = ids.filter((id) => diff(id) < 0).length
  const flat = ids.length - up - down
  const center = indices.get(city)!
  const shown = all || order.indexOf(active) >= LIST ? order : order.slice(0, LIST)
  const example = city === EXAMPLE.city && functional === EXAMPLE.functional && metric === EXAMPLE.metric
  const delta = diff(active)

  function reset() {
    setCity(EXAMPLE.city)
    setFunctional(EXAMPLE.functional)
    setMetric(EXAMPLE.metric)
    select('')
    setAll(false)
  }

  return (
    <Plate title={caption.title} intro={caption.intro} note={caption.note}
      sources={['LAW', 'FUA', 'POP107D', 'H7.stock', 'H7.build', 'BORDERS']}
      columns={columns} rows={values.rows}>
      {!example && (
        <p className="-mt-3 mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-l-2 border-(--light) py-1 pl-3 text-sm text-muted-foreground">
          <span>
            Textul de mai sus descrie {places[EXAMPLE.city][0]}, limitele din {boundaries[0]}, domiciliu {metrics[0].from} – {metrics[0].to}.
          </span>
          <button type="button" onClick={reset} className="inline-flex min-h-9 items-center gap-1.5 font-medium text-primary hover:underline">
            <RotateCcw aria-hidden className="size-3.5" />
            Revino la exemplu
          </button>
        </p>
      )}

      <div className="grid gap-5 @min-[761px]/edition:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] @min-[761px]/edition:items-start @min-[761px]/edition:gap-8">
        <PlaceSearch city={city} pick={(hit) => {
          // A city keeps the reader's boundary where it has one; a commune opens a boundary that includes it.
          const area = groups[hit.city]
          setCity(hit.city)
          if (!area.fua) setFunctional(false)
          else if (hit.id !== hit.city && !area.law.includes(hit.id)) setFunctional(true)
          else if (hit.id !== hit.city && !area.fua.includes(hit.id)) setFunctional(false)
          select(hit.id === hit.city ? '' : hit.id)
          setAll(false)
        }} />

        <div role="group" aria-label="Ce localități numărăm în jur">
          <span className="mb-1.5 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">Împrejurimile, după</span>
          <div className="grid grid-cols-2 gap-2">
            {boundaries.map((name, i) => {
              const list = i ? group.fua : group.law
              const on = Number(functional) === i
              if (!list) {
                return (
                  <p key={name} className="rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
                    <span className="block font-medium">{name}</span>
                    Fără o zonă comparabilă pentru acest oraș.
                  </p>
                )
              }
              const sum = total(list)
              return (
                <button key={name} type="button" aria-pressed={on}
                  onClick={() => { setFunctional(i === 1); setAll(false) }}
                  className="min-h-[4.5rem] rounded-lg border px-3 py-2.5 text-left tabular-nums hover:border-primary/50 aria-pressed:border-primary aria-pressed:bg-primary/[0.04] aria-pressed:ring-1 aria-pressed:ring-primary motion-safe:transition-colors">
                  <span className={'block text-sm font-semibold ' + (on ? 'text-primary' : '')}>{name}</span>
                  <span className="block text-xs text-muted-foreground">{count(list.length, 'localitate', 'localități')}</span>
                  <Amount value={sum} className={'mt-1 block text-[clamp(18px,4.6cqw,21px)] leading-tight font-semibold ' + ink[tone(sum)]} unit={[m.one, m.unit]} />
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div role="group" aria-label="Indicator și perioadă" className="mt-5 grid grid-cols-3 border-b">
        {metrics.map((item, i) => (
          <button key={i} type="button" aria-pressed={i === metric}
            aria-label={item.name + ' · ' + item.span + ', ' + item.from + ' – ' + item.to}
            onClick={() => { select(active); setMetric(i) }}
            className="-mb-px border-b-2 border-transparent px-1 pt-2 pb-2.5 text-left text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary sm:px-2">
            <span className="block text-sm leading-5 font-semibold">{item.name}<span className="block font-normal @min-[600px]/edition:inline"><span className="hidden @min-[600px]/edition:inline"> · </span>{item.span}</span></span>
            <span className="block text-xs leading-4 tabular-nums">{item.from.slice(0, 4)} {item.from.slice(-4)}–{item.to.slice(-4)}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-6 @min-[761px]/edition:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @min-[761px]/edition:gap-8">
        <figure className="m-0">
          <figcaption className="text-sm leading-5 text-muted-foreground" aria-live="polite">
            <strong className="font-semibold text-foreground">{places[city][0]}</strong> · {boundaries[Number(functional)]} ·{' '}
            {m.name.toLowerCase()}, {m.from} → {m.to}
          </figcaption>
          <svg viewBox={viewBox([city, ...ids])} className="mt-2 h-[clamp(240px,62cqw,400px)] w-full @min-[761px]/edition:h-[clamp(260px,38cqw,400px)]" aria-hidden="true">
            <path d={geo.paths[center]} fill="hsl(var(--muted))" stroke="var(--edge)" vectorEffect="non-scaling-stroke" />
            <circle cx={geo.labels[center * 3]} cy={geo.labels[center * 3 + 1]} r={geo.labels[center * 3 + 2] * 0.35} fill="var(--ink)" />
            {[...ids.filter((id) => id !== active), active].map((id) => (
              <path key={id} d={geo.paths[indices.get(id)!]} fill={fill[tone(diff(id))]}
                vectorEffect="non-scaling-stroke" strokeWidth={id === active ? 2.5 : 1}
                stroke={id === active ? 'var(--ink)' : 'var(--paper)'}
                fillOpacity={id === active ? 1 : 0.72} className="cursor-pointer hover:[fill-opacity:1]"
                onClick={() => select(id)}>
                <title>{places[id][0] + ' · ' + amount(diff(id), m.one, m.unit)}</title>
              </path>
            ))}
          </svg>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] font-medium @min-[761px]/edition:justify-center" aria-label="Legenda hărții">
            <li className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm bg-(--blue) opacity-[.72]" />Creștere · {up}</li>
            <li className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm bg-(--decline) opacity-[.72]" />Scădere · {down}</li>
            {flat > 0 && <li className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm bg-muted-foreground/45" />Fără schimbare · {flat}</li>}
            <li className="flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden className="relative grid size-3 place-items-center rounded-sm border border-(--edge) bg-muted"><span className="size-1.5 rounded-full bg-(--ink)" /></span>
              Orașul central, neinclus
            </li>
          </ul>
        </figure>

        <div className="min-w-0">
          <div aria-live="polite" className="tabular-nums">
            <h4 className="text-lg leading-6 font-semibold">
              {place[0]} <span className="text-sm font-normal text-muted-foreground">· jud. {place[1]}</span>
            </h4>
            <p className={'mt-1 text-[clamp(22px,6cqw,28px)] leading-tight font-semibold ' + ink[tone(delta)]}>
              {amount(delta, m.one, m.unit)}
              <span className="ml-2 text-base font-medium">{delta > 0 ? '+' : delta < 0 ? '−' : ''}{percent(Math.abs(100 * delta / place[m.start]))}</span>
            </p>
            <p className="mt-1 text-sm">
              {number(place[m.start])} <span className="text-muted-foreground">({m.from})</span> → {number(place[m.end])}{' '}
              <span className="text-muted-foreground">({m.to})</span>
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Locuințe terminate în 2025: {place[7] === null ? 'date indisponibile' : number(place[7])}
            </p>
          </div>
          <ol className="mt-4 divide-y border-y" aria-label={'Localitățile din jur, de la cea mai mare creștere'}>
            {shown.map((id) => (
              <li key={id}>
                <button type="button" aria-pressed={id === active} onClick={() => select(id)}
                  className="flex min-h-10 w-full items-center justify-between gap-3 px-2 text-left text-sm hover:bg-muted aria-pressed:bg-muted aria-pressed:font-semibold focus-visible:outline-offset-[-2px]">
                  <span className="truncate">{places[id][0]}</span>
                  <span className={'tabular-nums ' + ink[tone(diff(id))]}>{signed(diff(id))}</span>
                </button>
              </li>
            ))}
          </ol>
          {order.length > LIST && (
            <button type="button" onClick={() => setAll(!all)} aria-expanded={shown.length === order.length}
              className="mt-1 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary hover:underline">
              {shown.length === order.length ? 'Arată mai puține' : 'Toate cele ' + count(order.length, 'localitate', 'localități')}
              <ChevronDown aria-hidden className={'size-4 ' + (shown.length === order.length ? 'rotate-180' : '')} />
            </button>
          )}
        </div>
      </div>
    </Plate>
  )
}

// The signed number stays on one line; the unit may wrap under it on a phone.
function Amount({ value, unit, className }: { readonly value: number; readonly unit: readonly [string, string]; readonly className: string }) {
  const [n, ...rest] = amount(value, unit[0], unit[1]).split(' ')
  return (
    <span className={className}>
      <span className="whitespace-nowrap">{n}</span> <span className="text-[0.8em] font-medium">{rest.join(' ')}</span>
    </span>
  )
}
