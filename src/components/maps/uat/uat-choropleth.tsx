import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { t } from '@lingui/core/macro'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MapGestureHint } from '../map-gesture-hint'
import { fitBox, type ViewBox } from '../svg-zoom/view-box'
import { useSvgMapZoom } from '../svg-zoom/use-svg-map-zoom'
import { useUatHitTest } from './use-uat-hit-test'
import type { UatMapGeometry } from './uat-map-geometry'
import type { MapLayer } from './uat-map-layers'
import { LABEL_PX, visibleLabels } from './uat-map-labels'
import { uatAnchor } from './uat-map-placement'
import { UatMapSvg } from './uat-map-svg'
import { useTooltipAnchor, useUatPin } from './uat-map-tooltip-anchor'
import { UatTooltipFrame } from './uat-tooltip-frame'
import { useRenderedWidth } from './uat-map-viewport'

/** The table can read and pin the same identity as a coordinate hit, including after a free pan. */
export interface UatMapControls {
  readonly preview: (siruta: string | null) => void
  readonly pin: (siruta: string, origin: HTMLElement) => void
}

export function UatChoropleth({ geometry, county, label, layers, valueAt, nameAt, renderReading, onCounty, controls, missingClass }: {
  readonly geometry: UatMapGeometry
  readonly county?: string
  readonly label: string
  readonly layers: readonly MapLayer[]
  readonly valueAt: (index: number) => string | undefined
  readonly nameAt: (index: number) => string
  readonly renderReading: (index: number, pinned: boolean) => ReactNode
  readonly onCounty?: (code: string) => void
  readonly controls: Ref<UatMapControls>
  readonly missingClass?: string
}) {
  const full = useMemo<ViewBox>(() => {
    const country: ViewBox = [0, 0, geometry.width, geometry.height]
    return county && geometry.counties[county] ? fitBox(geometry.counties[county], country) : country
  }, [county, geometry])
  const indices = useMemo(() => new Map(geometry.siruta.map((code, index) => [code, index])), [geometry])
  const [hovered, setHovered] = useState<number | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [pinned, setPinned] = useUatPin(frame)
  const active = pinned ?? hovered
  const reading = active !== null
  const origin = useRef<HTMLElement | SVGSVGElement | null>(null)
  const focusLink = useRef(false)
  const restoring = useRef(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const clip = useRef<HTMLDivElement>(null)
  const tooltip = useTooltipAnchor(frame)
  const hit = useUatHitTest(geometry)
  const zoom = useSvgMapZoom({ full, frameRef: clip, surfaceRef: svgRef, requireStationaryPress: true, onGesture: () => { setHovered(null); setPinned(null) } })
  const { box } = zoom
  const width = useRenderedWidth(clip)
  const pxPerUnit = (width || 700) / box[2]
  const zoomed = !zoom.isFull(box)
  const moving = zoom.gesturing || zoom.animating

  const [measureText, setMeasureText] = useState<((text: string) => number) | undefined>()
  useLayoutEffect(() => {
    if (!clip.current?.clientWidth) return
    const ctx = document.createElement('canvas').getContext('2d')
    if (ctx) {
      // Reserve the width of the bold, active label as well.
      ctx.font = `700 ${LABEL_PX}px ${getComputedStyle(clip.current).fontFamily}`
      setMeasureText(() => (text: string) => ctx.measureText(text).width)
    }
  }, [width])
  const labels = useMemo(() => width ? visibleLabels(geometry, box, pxPerUnit, {
    only: county ? (i) => geometry.county[i] === county : undefined,
    max: 250, fitText: true, measureText,
    valueAt: box[2] <= full[2] / (county ? 2 : 8) ? valueAt : undefined,
  }) : [], [width, geometry, box, pxPerUnit, county, measureText, full, valueAt])

  const anchor = (index: number) => uatAnchor(geometry, index, box, tooltip.frameSize())
  const pin = (index: number, from: HTMLElement | SVGSVGElement) => {
    origin.current = from
    focusLink.current = true
    setHovered(null)
    setPinned(index)
  }
  useImperativeHandle(controls, () => ({
    preview: (code) => {
      if (restoring.current) return
      const index = code ? indices.get(code) ?? null : null
      if (index !== null) {
        setPinned(null)
        tooltip.followUat()
        if (!anchor(index)) zoom.zoomTo(full)
      }
      setHovered(index)
    },
    pin: (code, from) => {
      const index = indices.get(code)
      if (index === undefined || (county && geometry.county[index] !== county)) return
      tooltip.followUat()
      if (!anchor(index)) zoom.zoomTo(full)
      pin(index, from)
    },
  }))
  useLayoutEffect(() => {
    tooltip.place(active === null ? null : anchor(active))
    if (focusLink.current && tooltip.tooltipRef.current && !moving) {
      focusLink.current = false
      tooltip.tooltipRef.current.querySelector('a')?.focus({ preventScroll: origin.current === svgRef.current })
    }
  })

  useEffect(() => {
    if (!reading) return
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (pinned !== null && frame.current?.contains(document.activeElement)) {
        restoring.current = true
        origin.current?.focus()
        restoring.current = false
      }
      setPinned(null)
      setHovered(null)
    }
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('keydown', escape)
    }
  }, [reading, pinned, setPinned])
  const at = (clientX: number, clientY: number) => {
    const { x, y } = zoom.toGrid(clientX, clientY)
    const index = hit.at(x, y)
    return index !== null && (!county || geometry.county[index] === county) ? index : null
  }
  return <div className="min-w-0">
    <div role="group" aria-label={t`Mărirea hărții`} className="mb-2 flex gap-1">
      <Button variant="outline" size="icon" aria-label={t`Apropie`} disabled={!zoom.canZoomIn} onClick={() => zoom.zoomBy(2)}><Plus /></Button>
      <Button variant="outline" size="icon" aria-label={t`Depărtează`} disabled={!zoom.canZoomOut} onClick={() => zoom.zoomBy(0.5)}><Minus /></Button>
      <Button variant="outline" size="icon" aria-label={t`Resetează zoomul`} disabled={!zoom.canZoomOut} onClick={() => zoom.zoomTo(full)}><RotateCcw /></Button>
    </div>
    <div ref={frame} className="relative">
      <div ref={clip} className="overflow-hidden" {...zoom.frameProps}>
        <UatMapSvg geometry={geometry} label={label} layers={layers} labels={labels} viewport={{ svgRef, box, zoomed: zoomed || !!county, pxPerUnit }}
          scoped={!!county} missingClass={missingClass} focusCounty={null} highlight={active} style={zoom.surfaceStyle} tabIndex={-1}
          onPointerDown={zoom.pointer.onPointerDown} onPointerUp={zoom.pointer.onPointerEnd} onPointerCancel={zoom.pointer.onPointerEnd}
          onPointerMove={(event) => {
            if (zoom.pointer.onPointerMove(event) || moving || event.pointerType === 'touch' || pinned !== null) return
            tooltip.followPointer(event.clientX, event.clientY)
            setHovered(at(event.clientX, event.clientY))
          }}
          onPointerLeave={() => setHovered(null)}
          onClick={(event) => {
            if (zoom.consumeDrag() || moving) return
            const index = at(event.clientX, event.clientY)
            if (index === null) { setPinned(null); setHovered(null); return }
            if (!county && zoom.isHeadingFull() && onCounty) onCounty(geometry.county[index]!)
            else {
              // An edge of a visible polygon may be on screen while its label point is outside.
              tooltip.followPointer(event.clientX, event.clientY)
              pin(index, event.currentTarget)
            }
          }} />
      </div>
      {active !== null && !moving && <UatTooltipFrame name={nameAt(active)} pinned={pinned !== null} tooltipRef={tooltip.tooltipRef}>
        {renderReading(active, pinned !== null)}
      </UatTooltipFrame>}
      {zoom.wheelHint && <MapGestureHint />}
    </div>
  </div>
}
