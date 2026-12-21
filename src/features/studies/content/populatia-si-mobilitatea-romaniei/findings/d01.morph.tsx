import { loadDots } from './map-dots'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GroupComparison } from './d01.comparison'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { D01_WORDS, type GroupKey } from './d01.data'
import { GroupPicker, Landmarks, MapOutline } from './d01.map-kit'
import { GROUP_RANGES, MAP_ASPECT, type MapState } from './map-style'
import { MorphPainter, type DotsModule } from './d01.morph-painter'
import { MorphTooltip } from './d01.morph-tooltip'
import { useNames } from './map-tooltip'
import { useAutoplay, useCanvasPainter, useHoverPick, useLoadNear } from './map-canvas'

/**
 * Finding 1 as one map that changes measure. Counted as places, every locality
 * is the same dot; counted as people, each dot grows to its share of residents,
 * sweeping west to east.
 *
 * Load: the server draws only the box (its shape fixed, so nothing below moves)
 * and the country's outline. The 3,181 dots (27 KB gzipped) load when the map
 * nears the screen, and the canvas fades in under the outline once painted.
 * Render: one canvas, painted only while something moves. Resize: one repaint
 * per frame at most, skipped when the pixel size is unchanged; a move to a
 * screen with another pixel density repaints too.
 */

function createPainter(canvas: HTMLCanvasElement, dots: DotsModule): MorphPainter {
  return new MorphPainter(canvas, dots, 'places', null)
}

function MorphMap({ state, focus, box }: {
  readonly state: MapState
  readonly focus: GroupKey | null
  readonly box: RefObject<HTMLDivElement | null>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dots = useLoadNear(box, loadDots)
  const painterRef = useCanvasPainter(box, canvasRef, dots, createPainter)

  useEffect(() => {
    painterRef.current?.to(state, focus)
  }, [painterRef, dots, state, focus])

  const { names, request } = useNames()
  const { rank, onPointer, onLeave } = useHoverPick(canvasRef, painterRef, request)

  const group = GROUP_RANGES.find((range) => rank >= range.start && rank < range.end)
  const shown = dots && group && (focus === null || focus === group.key)
  const hovered = shown ? { rank, x: dots.DOTS_XY[2 * rank] ?? 0, y: dots.DOTS_XY[2 * rank + 1] ?? 0, residents: dots.DOTS_RESIDENTS[rank] ?? 0 } : null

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
      {hovered ? <MorphTooltip hovered={hovered} names={names} state={state} box={box} /> : null}
    </>
  )
}

function Switch({ state, onChoose }: { readonly state: MapState; readonly onChoose: (value: string) => void }) {
  return (
    <ToggleGroup type="single" value={state} onValueChange={onChoose} variant="outline" aria-label={D01_WORDS.switchLabel} className="justify-start">
      <ToggleGroupItem value="places" className="px-3">{D01_WORDS.placesShort}</ToggleGroupItem>
      <ToggleGroupItem value="people" className="px-3">{D01_WORDS.peopleShort}</ToggleGroupItem>
    </ToggleGroup>
  )
}

const CAPTIONS = [
  { key: 'places', title: D01_WORDS.asPlaces, note: D01_WORDS.asPlacesNote },
  { key: 'people', title: D01_WORDS.asPeople, note: D01_WORDS.asPeopleNote },
] as const

/** Both captions in one grid cell: the cell is as tall as the longer, so switching moves nothing. */
function Caption({ state }: { readonly state: MapState }) {
  return (
    <div className="grid min-w-0 flex-1 basis-64">
      {CAPTIONS.map(({ key, title, note }) => (
        <p key={key} className={`[grid-area:1/1] text-sm leading-5 ${key === state ? '' : 'invisible'}`} aria-hidden={key !== state}>
          <span className="font-semibold">{title}</span> <span className="text-muted-foreground">· {note}</span>
        </p>
      ))}
    </div>
  )
}

export function PlacesAndPeopleMorph({ comparison = false }: { readonly comparison?: boolean }) {
  const [state, setState] = useState<MapState>('places')
  const [focus, setFocus] = useState<GroupKey | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const touched = useRef(false)
  const [play] = useState(() => () => {
    if (!touched.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) setState('people')
  })
  useAutoplay(box, play)
  const choose = (value: string) => {
    if (value !== 'places' && value !== 'people') return
    touched.current = true
    setState(value)
  }

  const map = (
    <div
      ref={box}
      role="img"
      aria-label={state === 'places' ? D01_WORDS.mapLabelPlaces : D01_WORDS.mapLabelPeople}
      className={comparison ? 'relative w-full' : 'relative mt-5 w-full'}
      style={{ aspectRatio: MAP_ASPECT }}
    >
      <MorphMap state={state} focus={focus} box={box} />
      <MapOutline />
      <Landmarks visible={state === 'people' && focus === null} />
    </div>
  )

  if (comparison) {
    return (
      <div className="grid gap-6">
        <div className="mx-auto w-full max-w-2xl">
          {map}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span aria-live="polite">{state === 'places' ? 'Un punct pe unitate' : 'Cercuri după populație'}</span>
            <Button type="button" variant="outline" className="px-3 text-xs text-foreground" onClick={() => choose(state === 'places' ? 'people' : 'places')}>
              <ArrowLeftRight aria-hidden="true" />
              {state === 'places' ? 'Arată populația' : 'Puncte egale'}
            </Button>
          </div>
        </div>
        <GroupComparison focus={focus} onFocus={setFocus} />
      </div>
    )
  }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Caption state={state} />
        <Switch state={state} onChoose={choose} />
      </div>
      {map}
      <GroupPicker state={state} focus={focus} onFocus={setFocus} />
    </div>
  )
}
