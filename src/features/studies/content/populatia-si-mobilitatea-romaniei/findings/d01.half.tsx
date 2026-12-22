import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import * as Slider from '@radix-ui/react-slider'
import { Button } from '@/components/ui/button'
import { formatStudyCount, formatStudyPercent } from '@/features/studies/lib/study-format'
import { STUDY_DISPLAY } from '@/features/studies/components/study-theme'
import { D01_WORDS } from './d01.data'
import { HALF, loadRanking, type Ranking } from './d01.half.data'
import { GRID, MAP_ASPECT } from './map-style'
import { FRAME_OUTLINE } from './d01.morph.frame'
import { LocalityTooltip } from './d01.morph-tooltip'
import { useLoadNear } from './map-canvas'

const number = (value: number) => formatStudyCount(value, 'ro')
const percent = (part: number, total: number) => formatStudyPercent((100 * part) / total, 'ro')

// Offset the names into free space around the edge of the country. Leaders
// start at the bubble's edge, so neither the name nor the line covers its area.
const LABELS = [
  [2880, 2660], [1090, 510], [3330, 413], [3950, 1940], [45, 1935], [2100, 1360], [1050, 2580],
] as const

function CityNames({ data, rank }: { readonly data: Ranking; readonly rank: number }) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {LABELS.map(([x, y], i) => {
        const point = data.cities[i]
        if (!point || point.rank > rank) return null
        const length = Math.hypot(x - point.x, y - point.y)
        const offset = (point.radius + 8) / length
        const name = data.names.name[i]
        return (
          <div key={name} className={i > 4 ? 'hidden @lg/map:block' : undefined}>
            <svg viewBox={`0 0 ${GRID.width} ${GRID.height}`} className="absolute inset-0 size-full">
              <line x1={point.x + (x - point.x) * offset} y1={point.y + (y - point.y) * offset} x2={x} y2={y}
                className="stroke-foreground/60" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            </svg>
            <span
              className={`absolute -translate-y-1/2 rounded-sm bg-background/90 px-1 text-[11px] leading-4 font-medium whitespace-nowrap @lg/map:text-sm ${i === 3 || i === 6 || i === 1 ? '-translate-x-full' : ''}`}
              style={{ left: `${100 * x / GRID.width}%`, top: `${100 * y / GRID.height}%` }}
            >
              {name}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function CensusMap({ data, rank, markLatest }: { readonly data: Ranking | null; readonly rank: number; readonly markLatest: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState(-1)
  const picked = data?.cities[hover]
  const latest = markLatest ? data?.cities[rank - 1] : undefined
  return (
    <div ref={box} className="relative w-full @container/map" style={{ aspectRatio: MAP_ASPECT }}
      role="img" aria-label={`România în 2021. Localități evidențiate în ordinea populației, de la cea mai mare până la poziția ${rank}.`}>
      <svg viewBox={`0 0 ${GRID.width} ${GRID.height}`} className="block size-full" aria-hidden="true"
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHover(-1) }}
        onPointerDown={(event) => { if (event.target === event.currentTarget) setHover(-1) }}>
        <g pointerEvents="none">
          <path d={FRAME_OUTLINE} className="fill-choropleth-1/25 stroke-foreground/55" strokeLinejoin="round" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
          <path d={data?.counties} fill="none" className="stroke-foreground/20" strokeWidth=".8" vectorEffect="non-scaling-stroke" />
          <path d={data?.context} className="stroke-muted-foreground/25" strokeLinecap="round" strokeWidth="13" />
        </g>
        {data?.cities.map(({ x, y, radius, rank: position }, i) => (
          <circle key={position} cx={x} cy={y} r={position <= rank ? radius : 6.5}
            className={position <= rank ? 'cursor-help fill-choropleth-5/90 stroke-background' : 'fill-muted-foreground/25'}
            strokeWidth=".9" vectorEffect="non-scaling-stroke" pointerEvents={position <= rank ? 'auto' : 'none'}
            onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}
            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHover(-1) }} />
        ))}
        {latest && !picked && (
          <circle cx={latest.x} cy={latest.y} r={latest.radius + 22} pointerEvents="none"
            className="fill-none stroke-foreground" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        )}
        {picked && picked.rank <= rank && (
          <g pointerEvents="none">
            <line x1={picked.x} y1={picked.y} x2={picked.anchorX} y2={picked.anchorY} className="stroke-foreground" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <g transform={`translate(${picked.anchorX} ${picked.anchorY})`}>
              <path d="M-38 0h76M0-38v76" className="stroke-background" strokeWidth="4" vectorEffect="non-scaling-stroke" />
              <path d="M-38 0h76M0-38v76" className="stroke-foreground" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </g>
          </g>
        )}
      </svg>
      {data && <CityNames data={data} rank={rank} />}
      {data && picked && picked.rank <= rank && (
        <LocalityTooltip hovered={{ ...picked, rank: hover }} radius={picked.radius} names={data.names} box={box}>
          <p className="mt-1 text-muted-foreground">Locul {picked.rank} în țară după populație</p>
        </LocalityTooltip>
      )}
    </div>
  )
}

function Measure({ value, total, label }: { readonly value: number; readonly total: number; readonly label: string }) {
  return (
    <div>
      <p className={`${STUDY_DISPLAY} text-3xl leading-none font-semibold tracking-tight text-choropleth-5 tabular-nums @md/figure:text-5xl`}>{percent(value, total)}</p>
      <p className="mt-1 text-sm font-medium @md/figure:text-base">{label}</p>
      <div className="relative my-2.5 h-2.5 bg-foreground/10" aria-hidden="true">
        <div className="h-full bg-choropleth-5" style={{ width: `${100 * value / total}%` }} />
        <span className="absolute inset-y-[-3px] left-1/2 border-l border-foreground/60" />
      </div>
      <p className="text-[clamp(.625rem,3.55cqi,.75rem)] text-muted-foreground tabular-nums @md/figure:text-sm">{number(value)} din {number(total)}</p>
    </div>
  )
}

export function HalfPopulation() {
  const root = useRef<HTMLDivElement>(null)
  const data = useLoadNear(root, loadRanking)
  const [rank, setRank] = useState(HALF.places)
  const [playing, setPlaying] = useState(false)
  const [markLatest, setMarkLatest] = useState(false)
  const latest = data?.cities[rank - 1]
  const residents = latest?.cumulative ?? HALF.population
  const move = (next: number) => {
    setPlaying(false)
    setMarkLatest(true)
    setRank(next)
  }

  useEffect(() => {
    if (!playing) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 4200)
      setRank(1 + Math.round((HALF.places - 1) * t ** 1.7))
      if (t < 1 && !media.matches) frame = requestAnimationFrame(tick)
      else setPlaying(false)
    }
    let frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  return (
    <div ref={root} className="mx-auto grid max-w-2xl grid-cols-1 gap-6">
      <div>
        <CensusMap data={data} rank={rank} markLatest={markLatest} />
        <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <span aria-hidden="true" className="flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-choropleth-5" />
            <span className="size-2.5 rounded-full bg-choropleth-5" />
            <span className="size-4 rounded-full bg-choropleth-5" />
          </span>
          Cercurile albastre arată mărimea populației.
        </p>
      </div>
      <div className="min-w-0">
        <div className="grid grid-cols-2 gap-4 @md/figure:gap-10">
          <Measure value={rank} total={HALF.allPlaces} label="din localități" />
          <Measure value={residents} total={HALF.allPeople} label="din populație" />
        </div>
        <div className="mt-6 border-t pt-4">
          <p className="text-sm font-medium">De la cea mai populată localitate în jos</p>
          <div className="mt-2 flex items-center gap-3">
            <Button type="button" size="icon" variant="outline" aria-label="Elimină ultima localitate" disabled={!data || rank === 1} onClick={() => move(rank - 1)}>
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Slider.Root min={1} max={HALF.places} step={1} value={[rank]} disabled={!data} onValueChange={([next]) => { if (next !== undefined) move(next) }}
              className="relative flex h-10 min-w-0 flex-1 touch-none items-center select-none">
              <Slider.Track className="relative h-1.5 grow rounded-full bg-foreground/10">
                <Slider.Range className="absolute h-full rounded-full bg-choropleth-5" />
              </Slider.Track>
              <Slider.Thumb aria-label="Număr de localități" aria-valuetext={`${rank} din ${HALF.places}, ${percent(residents, HALF.allPeople)} din populație`}
                className="block size-5 cursor-grab rounded-full border-2 border-choropleth-5 bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none" />
            </Slider.Root>
            <Button type="button" size="icon" variant="outline" aria-label="Adaugă următoarea localitate" disabled={!data || rank === HALF.places} onClick={() => move(rank + 1)}>
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
          <p className="min-h-5 truncate text-xs leading-5 text-muted-foreground tabular-nums">
            {latest && data && `Locul ${rank} · ${data.names.name[rank - 1]} · ${D01_WORDS.residentsOf(latest.residents)}`}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
            <Button type="button" variant="outline" className="px-3 text-xs motion-reduce:hidden" disabled={!data}
              onClick={() => {
                if (!playing) setRank(1)
                setMarkLatest(playing)
                setPlaying(!playing)
              }}>
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {playing ? 'Oprește' : 'Pornește animația'}
            </Button>
            <Button type="button" variant="ghost" className="px-2 text-xs" disabled={!data || rank === HALF.places} onClick={() => move(HALF.places)}>
              <RotateCcw aria-hidden="true" /> Primele {HALF.places}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
