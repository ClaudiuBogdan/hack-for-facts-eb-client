import { RingsTooltip, TerritoryOutline } from './d02.territories'
import { loadData, type MapData } from './territory-data'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { RINGS_CLAIMS, RINGS_WORDS, STEPS, type Layer, type Step } from './d02.rings.data'
import { RINGS_INKS, RingsPainter, layerInk } from './d02.rings.painter'
import { Landmarks, MapOutline } from './d01.map-kit'
import { MAP_ASPECT, MAP_INKS, cssColor } from './map-style'
import { useAutoplay, useCanvasPainter, useHoverPick, useLoadNear } from './map-canvas'

/**
 * The 100 territories on the UATs, built from the inside out: the
 * municipalities, then the first ring, then the second. The map shows land, and
 * the municipalities are a small part of it, so a bar of residents fills beside
 * it step by step. Hovering a UAT outlines every territory it is listed in.
 * The shapes (the statistics map's, ~470 KB) and the layers load near the screen.
 */

function createPainter(canvas: HTMLCanvasElement, data: MapData): RingsPainter {
  return new RingsPainter(canvas, data, 0)
}

function RingsCanvas({ step, data, box }: {
  readonly step: Step
  readonly data: MapData | null
  readonly box: RefObject<HTMLDivElement | null>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const painterRef = useCanvasPainter(box, canvasRef, data, createPainter)
  useEffect(() => {
    painterRef.current?.to(step)
  }, [painterRef, data, step])
  const { rank: index, onPointer, onLeave } = useHoverPick(canvasRef, painterRef, () => undefined)

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={onLeave}
        className="absolute inset-0 size-full opacity-0 transition-opacity duration-300 motion-reduce:transition-none data-ready:opacity-100"
        aria-hidden="true"
      />
      {data && index >= 0 ? <TerritoryOutline data={data} index={index} step={step} /> : null}
      {data && index >= 0 ? <RingsTooltip data={data} index={index} box={box} /> : null}
    </>
  )
}

/** All three captions in one grid cell: the cell is as tall as the longest, so stepping moves nothing. */
function Caption({ step }: { readonly step: Step }) {
  return (
    <div className="grid min-w-0 flex-1 basis-64">
      {STEPS.map((key) => (
        <p key={key} className={`[grid-area:1/1] text-sm leading-5 ${key === step ? '' : 'invisible'}`} aria-hidden={key !== step}>
          <span className="font-semibold">{RINGS_WORDS.steps[key].title}</span> <span className="text-muted-foreground">· {RINGS_WORDS.steps[key].note}</span>
        </p>
      ))}
    </div>
  )
}

function Steps({ step, onChoose }: { readonly step: Step; readonly onChoose: (value: string) => void }) {
  return (
    <ToggleGroup type="single" value={String(step)} onValueChange={onChoose} variant="outline" aria-label={RINGS_WORDS.switchLabel} className="flex-wrap justify-start">
      {STEPS.map((key) => (
        <ToggleGroupItem key={key} value={String(key)} className="px-3">
          {RINGS_WORDS.steps[key].short}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Where each layer ends along the bar, in percent of Romania's residents: the cumulative claims. */
const ENDS: readonly number[] = [RINGS_CLAIMS.cores.value, RINGS_CLAIMS.firstRing.value, RINGS_CLAIMS.all.value]

/** Romania's residents as one bar; each layer's stretch takes its colour when the map shows it. */
function ResidentsBar({ step }: { readonly step: Step }) {
  return (
    <div className="mt-5 px-2">
      <p className="text-xs leading-4 text-muted-foreground">{RINGS_WORDS.barLabel}</p>
      <div className="relative mt-1.5 h-3 overflow-hidden rounded-sm" style={{ backgroundColor: cssColor(RINGS_INKS.outside) }} aria-hidden="true">
        {ENDS.map((end, layer) => {
          const start = ENDS[layer - 1] ?? 0
          return (
            <span
              key={end}
              className="absolute inset-y-0 transition-colors duration-500 motion-reduce:transition-none"
              style={{
                left: `${start}%`,
                width: `${end - start}%`,
                backgroundColor: layer <= step ? cssColor(layerInk(layer as Layer)) : 'transparent',
                transitionDelay: layer <= step && layer > 0 ? `${(layer - 1) * 150}ms` : '0ms',
              }}
            />
          )
        })}
        {ENDS.map((end) => (
          <span key={`edge${end}`} className="absolute inset-y-0 w-px bg-background" style={{ left: `${end}%` }} />
        ))}
      </div>
    </div>
  )
}

const LEGEND: readonly Layer[] = [0, 1, 2, 3]

function Legend({ step }: { readonly step: Step }) {
  return (
    <ul className="mt-3 flex flex-col">
      {LEGEND.map((layer) => {
        const on = layer === 3 || layer <= step
        return (
          <li
            key={layer}
            className={`grid grid-cols-[auto_4.5rem_minmax(0,1fr)] items-baseline gap-x-2.5 px-2 py-1 text-sm leading-5 transition-opacity duration-300 motion-reduce:transition-none ${on ? '' : 'opacity-35'}`}
          >
            <span className="size-3 translate-y-0.5 rounded-sm" style={{ backgroundColor: cssColor(layerInk(layer)), boxShadow: layer === 3 ? `inset 0 0 0 1px ${cssColor(MAP_INKS.counties)}` : undefined }} aria-hidden="true" />
            <span className="font-semibold tabular-nums">{RINGS_WORDS.shareOf(layer)}</span>
            <span className="text-muted-foreground">{RINGS_WORDS.legend[layer]()}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** How long the autoplay holds each picture, from the moment the map is drawn and on screen. */
const CITIES_ALONE = 2200
const FIRST_RING_ALONE = 2800

function isStep(value: string): value is `${Step}` {
  return value === '0' || value === '1' || value === '2'
}

export function MetropolitanRingsMap() {
  const [step, setStep] = useState<Step>(0)
  const box = useRef<HTMLDivElement>(null)
  const data = useLoadNear(box, loadData)
  const touched = useRef(false)
  // The sequence starts once the map is on screen AND drawn: the cities stay
  // alone for a while before the first ring, however long the shapes took.
  const [seen, setSeen] = useState(false)
  const [play] = useState(() => () => setSeen(true))
  useAutoplay(box, play)
  const ready = seen && data !== null
  useEffect(() => {
    if (!ready || touched.current) return
    const timers = [
      window.setTimeout(() => {
        if (!touched.current) setStep(1)
      }, CITIES_ALONE),
      window.setTimeout(() => {
        if (!touched.current) setStep(2)
      }, CITIES_ALONE + FIRST_RING_ALONE),
    ]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [ready])
  const choose = (value: string) => {
    if (!isStep(value)) return
    touched.current = true
    setStep(Number(value) as Step)
  }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Caption step={step} />
        <Steps step={step} onChoose={choose} />
      </div>
      <div ref={box} role="img" aria-label={RINGS_WORDS.mapLabel[step]} className="relative mt-5 w-full" style={{ aspectRatio: MAP_ASPECT }}>
        <RingsCanvas step={step} data={data} box={box} />
        <MapOutline />
        <Landmarks visible={data !== null} />
      </div>
      <ResidentsBar step={step} />
      <Legend step={step} />
      <p className="mt-2 px-2 text-xs leading-5 text-muted-foreground">
        {RINGS_WORDS.overlap} {RINGS_WORDS.hint}
      </p>
    </div>
  )
}
