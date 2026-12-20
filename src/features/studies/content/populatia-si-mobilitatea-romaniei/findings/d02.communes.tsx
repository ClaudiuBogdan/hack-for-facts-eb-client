import { useEffect, useId, useRef, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { Landmarks, MapOutline } from './d01.map-kit'
import { cssColor, GRID, MAP_ASPECT } from './map-style'
import { metropolitanLayers } from './d02.rings.data'
import { RingsPainter } from './d02.rings.painter'
import { RingsTooltip, TerritoryOutline } from './d02.territories'
import { loadData, type MapData } from './territory-data'
import { useCanvasPainter, useHoverPick, useLoadNear } from './map-canvas'

const colors = {
  communes: { token: 'choropleth-5' },
  urban: { token: 'choropleth-2' },
}
type Group = keyof typeof colors

function createPainter(canvas: HTMLCanvasElement, data: MapData) {
  const layers = metropolitanLayers(data.layers, data.geometry.kind)
  return new RingsPainter(canvas, { ...data, layers }, 0, {
    layers: [colors.urban, colors.communes, colors.communes],
    outside: { token: 'background' },
  })
}

function Centers({ data }: { readonly data: MapData }) {
  const { labels } = data.geometry
  return (
    <svg
      viewBox={`0 0 ${GRID.width} ${GRID.height}`}
      className="pointer-events-none absolute inset-0 size-full fill-foreground stroke-background"
      aria-hidden="true"
    >
      {data.territories.map(({ core }) => (
        <circle
          key={core}
          cx={labels[3 * core]}
          cy={labels[3 * core + 1]}
          r={19}
          strokeWidth={6}
          className="@max-lg/figure:[r:25px]"
        />
      ))}
    </svg>
  )
}

export function CommuneMap() {
  const [focus, setFocus] = useState<Group | null>(null)
  const mapId = useId()
  const { t } = useLingui()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const intro = useRef(true)
  const data = useLoadNear(box, loadData)
  const painter = useCanvasPainter(box, canvas, data, createPainter)
  const { rank, onPointer, onLeave, clear } = useHoverPick(canvas, painter, () => undefined)

  const active = data && rank >= 0 && data.layers[rank] !== 3
  const group = data?.geometry.kind[rank] === 'comuna' ? 'communes' : 'urban'

  useEffect(() => {
    if (!active) return
    const dismiss = (event: PointerEvent) => {
      if (event.target !== canvas.current) clear()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clear()
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [active, clear])

  useEffect(() => {
    if (!data) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const reveal = () => {
      intro.current = false
      painter.current?.to(2, focus === 'communes' ? [0] : focus === 'urban' ? [1, 2] : [])
    }
    // Give the centers a brief lead before the two rings spread out.
    // A group choice always takes effect immediately.
    const timer = intro.current && !focus && !motion.matches ? window.setTimeout(reveal, 400) : undefined
    if (timer === undefined) reveal()
    motion.addEventListener('change', reveal)
    return () => {
      window.clearTimeout(timer)
      motion.removeEventListener('change', reveal)
    }
  }, [data, focus, painter])

  return (
    <div className="mx-auto mt-5 max-w-2xl">
      <div
        id={mapId}
        ref={box}
        className="relative w-full [&_[data-uat-tooltip]]:max-w-[min(18rem,calc(100%-8px))]"
        style={{ aspectRatio: MAP_ASPECT }}
        role="img"
        aria-label={t`Teritoriile metropolitane din România. Comunele și orașele sunt marcate în două nuanțe de albastru. Punctele indică municipiile centrale.`}
      >
        <canvas
          ref={canvas}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={onLeave}
          className="absolute inset-0 size-full opacity-0 transition-opacity duration-300 motion-reduce:transition-none data-ready:opacity-100"
          aria-hidden="true"
        />
        <MapOutline />
        {data && <Centers data={data} />}
        <div className="hidden @lg/figure:block">
          <Landmarks visible={data !== null} />
        </div>
        {active && (
          <>
            <TerritoryOutline data={data} index={rank} step={2} />
            <RingsTooltip data={data} index={rank} box={box} color={cssColor(colors[group])} />
          </>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs @xl/figure:text-sm">
        {(['communes', 'urban'] as const).map((key) => (
          <Button
            key={key}
            type="button"
            variant="ghost"
            className="h-10 gap-1.5 border border-transparent px-2 text-inherit aria-pressed:border-foreground aria-pressed:bg-muted"
            aria-pressed={focus === key}
            aria-controls={mapId}
            onClick={() => setFocus(focus === key ? null : key)}
          >
            <span className="size-3 rounded-sm" style={{ backgroundColor: cssColor(colors[key]) }} aria-hidden="true" />
            {key === 'communes' ? <Trans>Comune</Trans> : <Trans>Orașe și municipii</Trans>}
          </Button>
        ))}
        <span className="inline-flex items-center gap-1.5 px-2 text-muted-foreground">
          <span className="size-1.5 rounded-full bg-foreground" aria-hidden="true" />
          <Trans>Centru metropolitan</Trans>
        </span>
      </div>
    </div>
  )
}
