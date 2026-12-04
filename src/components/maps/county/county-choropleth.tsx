import { useId, useLayoutEffect, useMemo, useRef, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { Link, type LinkOptions } from '@tanstack/react-router'
import { COUNTY_MAP_WIDTH, countyLabelPixels } from '@/features/statistics/lib/county-map'
import type { CountyShapes } from '@/features/statistics/lib/county-shapes'
import { useCountyDragGuard } from './use-county-drag-guard'
import { CountyHatchPattern } from './county-hatch-pattern'
import type { useCountyReading } from './use-county-reading'
import { useRenderedWidth } from '@/features/statistics/components/uat-map/uat-map-viewport'
import { cn } from '@/lib/utils'

export interface CountyMapSelection {
  readonly colors: ReadonlyMap<string, string>
  readonly canAdd: boolean
  readonly onToggle: (code: string) => void
}

export interface CountyMark {
  readonly name: string
  readonly fillClass?: string
  readonly opacity?: number
  readonly onDark?: boolean
  /** A fixed palette may change its contrast independently of the theme's foreground and background. */
  readonly labelClass?: string
  /** A missing Hub figure has a hover reading but no link or entry in the ranked list. */
  readonly hoverOnly?: boolean
  readonly labelHalo?: string
  readonly selectable?: boolean
  readonly readingName?: string
}

export function CountyChoropleth({
  geometry,
  label,
  reading,
  countyAt,
  renderReading,
  countyLink,
  onActivate,
  chosen,
  selection,
  fallback,
  missingClass,
  variant = 'map',
  minimumTargetPixels = 0,
}: {
  readonly geometry: CountyShapes | null
  readonly label: string
  readonly reading: ReturnType<typeof useCountyReading>
  readonly countyAt: (code: string) => CountyMark
  readonly renderReading: (code: string, held: boolean) => ReactNode
  readonly countyLink?: ((code: string) => LinkOptions | undefined) | null
  readonly onActivate?: (code: string, input: 'keyboard' | 'pointer') => void
  readonly selection?: CountyMapSelection
  readonly chosen?: string
  readonly fallback?: ReactNode
  /** Defaults to the hub's hatching. A domain can use its legend's missing style instead. */
  readonly missingClass?: string
  /** The existing Hub band keeps its hatch reference and keyboard/hover reading above a touch pin. */
  readonly variant?: 'map' | 'hub'
  /** Enlarge non-link targets into empty space at the map edge, in rendered CSS pixels. */
  readonly minimumTargetPixels?: number
}) {
  const { active, held, frameRef, tooltip, pointAt, setTransient, pinned, setPinned } = reading
  const width = useRenderedWidth(frameRef)
  const targetRadius = width ? minimumTargetPixels * COUNTY_MAP_WIDTH / (2 * width) : 0
  const fontSize = width ? (countyLabelPixels(width) * COUNTY_MAP_WIDTH) / width : 11
  const shapes = useMemo(() => new Map(geometry?.counties.map((shape) => [shape.code, shape])), [geometry])
  const activeShape = active ? shapes.get(active) : undefined
  const marks = new Map(geometry?.counties.map(({ code }) => [code, countyAt(code)]))
  const activeMark = activeShape && marks.get(activeShape.code)
  const pointerType = useRef('mouse')
  const generatedId = useId()
  const hub = variant === 'hub'
  const patternId = hub ? 'hub-county-no-data' : generatedId
  const tooltipId = selection ? `${generatedId}-tooltip` : undefined
  const { press, handlers: dragGuard } = useCountyDragGuard(pointAt)
  const pinTrigger = useRef<HTMLAnchorElement | SVGElement | null>(null)

  useLayoutEffect(() => {
    const frame = tooltip.frameSize()
    tooltip.place(
      activeShape && geometry
        ? {
            x: (activeShape.label[0] / COUNTY_MAP_WIDTH) * frame.width,
            y: (activeShape.label[1] / geometry.height) * frame.height,
          }
        : null,
    )
  })

  const hover = (event: PointerEvent, code?: string) => {
    if (event.pointerType === 'touch') return
    if (code) {
      tooltip.followPointer(event.clientX, event.clientY)
      setTransient(code)
    } else pointAt()
  }
  const pinOnTap = (code?: string) => {
    tooltip.followUat()
    setPinned(code, { clearTransient: !hub })
  }

  const pressCounty = (event: PointerEvent, code: string) => {
    pointerType.current = event.pointerType
    if (event.pointerType === 'touch' && onActivate) pointAt(code)
  }
  const clickCounty = (code: string, detail: number) => {
    if (selection && marks.get(code)?.selectable && (detail === 0 || pointerType.current !== 'touch')) {
      if (selection.canAdd || selection.colors.has(code)) selection.onToggle(code)
    } else if (onActivate) onActivate(code, detail === 0 ? 'keyboard' : 'pointer')
    else if (pointerType.current === 'touch') pinOnTap(pinned === code ? undefined : code)
  }

  return (
    <div
      ref={frameRef}
      className="relative min-w-0"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        if (tooltip.tooltipRef.current?.contains(event.target as Node)) pinTrigger.current?.focus({ preventScroll: true })
        tooltip.followUat()
        setPinned(undefined, { clearTransient: true })
      }}
    >
      {geometry ? (
        <svg
          viewBox={`0 0 ${COUNTY_MAP_WIDTH} ${geometry.height.toFixed(0)}`}
          className="block h-auto w-full touch-manipulation"
          role="group"
          aria-label={label}
          data-county-map=""
          {...dragGuard}
          onPointerMove={(event) => {
            dragGuard.onPointerMove(event)
            if (event.pointerType !== 'touch') tooltip.followPointer(event.clientX, event.clientY)
          }}
          onPointerLeave={(event) => {
            dragGuard.onPointerLeave(event)
            hover(event)
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setPinned(undefined)
          }}
        >
          {!missingClass && <CountyHatchPattern id={patternId} />}
          {/* All county paths paint above the extensions. Enclosed București uses the separate picker. */}
          {targetRadius > 0 && !countyLink && (
            <g aria-hidden="true">
              {geometry.counties.filter((shape) => shape.code !== 'B' && shape.room < targetRadius && !marks.get(shape.code)?.hoverOnly).map((shape) => (
                <circle
                  key={shape.code}
                  data-county-hit={shape.code}
                  cx={shape.label[0]} cy={shape.label[1]} r={targetRadius}
                  fill="transparent"
                  className={onActivate ? 'cursor-pointer' : undefined}
                  onPointerEnter={(event) => hover(event, shape.code)}
                  onPointerLeave={(event) => hover(event)}
                  onPointerDown={(event) => pressCounty(event, shape.code)}
                  onClick={(event) => clickCounty(shape.code, event.detail)}
                />
              ))}
            </g>
          )}
          {geometry.counties.map((shape) => {
            const code = shape.code
            const mark = marks.get(code)!
            const checkbox = selection && mark.selectable
            const checked = checkbox ? selection.colors.has(code) : undefined
            const disabled = checkbox ? !checked && !selection.canAdd : undefined
            const dimmed = selection && active && active !== code
            const pointer = {
              onPointerEnter: (event: PointerEvent) => hover(event, code),
              onPointerLeave: (event: PointerEvent) => hover(event),
            }
            const path = (
              <path
                d={shape.d}
                fillRule="evenodd"
                vectorEffect="non-scaling-stroke"
                strokeWidth={1}
                strokeLinejoin="round"
                fill={mark.fillClass || missingClass ? undefined : `url(#${patternId})`}
                fillOpacity={mark.opacity}
                className={cn(mark.fillClass ? [mark.fillClass, 'stroke-background'] : (missingClass ?? 'stroke-background'), selection && 'transition-opacity duration-150', dimmed && 'opacity-45')}
              />
            )
            if (mark.hoverOnly)
              return (
                <g key={code} {...pointer}>
                  {path}
                </g>
              )
            const interaction = {
              ...pointer,
              'aria-label': mark.name,
              onPointerDown: (event: PointerEvent) => pressCounty(event, code),
              onFocus: (event: FocusEvent) => {
                if (event.currentTarget.matches(':focus-visible') || (!hub && !press.current)) pointAt(code)
              },
              onBlur: () => setTransient(undefined),
            }
            const link = countyLink?.(code)
            if (link)
              return (
                <Link
                  key={code}
                  {...link}
                  {...interaction}
                  className="cursor-pointer outline-hidden"
                  onKeyDown={(event) => {
                    if (event.key !== ' ') return
                    event.preventDefault()
                    event.currentTarget.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
                  }}
                  onClick={(event) => {
                    if (event.detail === 0 || pointerType.current !== 'touch' || pinned === code) return
                    event.preventDefault()
                    pinTrigger.current = event.currentTarget
                    pinOnTap(code)
                  }}
                >
                  {path}
                </Link>
              )
            return (
              <g
                key={code}
                {...interaction}
                data-drill-county={onActivate ? code : undefined}
                role={checkbox ? 'checkbox' : onActivate ? 'button' : 'img'}
                aria-checked={checked}
                aria-disabled={disabled}
                aria-describedby={active === code ? tooltipId : undefined}
                tabIndex={0}
                className={cn('outline-hidden', (onActivate || checkbox) && 'cursor-pointer', disabled && 'cursor-not-allowed')}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  if (checkbox || onActivate) clickCounty(code, 0)
                  else {
                    tooltip.followUat()
                    setPinned(code, { clearTransient: true })
                  }
                }}
                onClick={(event) => {
                  if (selection && pointerType.current === 'touch') pinTrigger.current = event.currentTarget
                  clickCounty(code, event.detail)
                }}
              >
                {path}
              </g>
            )
          })}
          {selection && Array.from(selection.colors, ([code, color]) => {
            const shape = shapes.get(code)
            return shape && <path key={code} d={shape.d} fill="none" stroke={color} vectorEffect="non-scaling-stroke" strokeWidth={3} strokeLinejoin="round" className="pointer-events-none" />
          })}
          {[chosen, active === chosen ? undefined : active].map((code) => {
            const shape = code && shapes.get(code)
            return shape ? (
              <path key={code} d={shape.d} fill="none" vectorEffect="non-scaling-stroke" strokeWidth={2} strokeLinejoin="round" className="pointer-events-none stroke-foreground" />
            ) : null
          })}
          <g className="pointer-events-none select-none" aria-hidden="true">
            {geometry.counties.map((shape) => {
              if (shape.room < fontSize * 0.4 && active !== shape.code) return null
              const mark = marks.get(shape.code)!
              const dark = mark.onDark ?? (mark.opacity !== undefined && mark.opacity >= 0.6)
              return (
                <text
                  key={shape.code}
                  x={shape.label[0]}
                  y={shape.label[1]}
                  fontSize={fontSize}
                  strokeWidth={mark.labelHalo ? fontSize * 0.28 : undefined}
                  strokeLinejoin={mark.labelHalo ? 'round' : undefined}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={cn(
                    'font-mono font-medium tracking-wide',
                    mark.labelHalo && [mark.labelHalo, '[paint-order:stroke]'],
                    selection && 'transition-opacity duration-150',
                    selection && active && active !== shape.code && 'opacity-30',
                    mark.labelClass ?? (dark ? 'fill-background' : mark.onDark === false ? 'fill-foreground' : 'fill-foreground/80'),
                    active === shape.code && 'font-bold',
                  )}
                >
                  {shape.code}
                </text>
              )
            })}
          </g>
        </svg>
      ) : (
        fallback
      )}
      {activeShape && activeMark && (
        <div
          id={tooltipId}
          ref={tooltip.tooltipRef}
          data-county-tooltip={held ? 'pinned' : 'hover'}
          {...(held ? { role: 'group', 'aria-label': activeMark.readingName ?? activeShape.name } : { 'aria-hidden': true })}
          className={cn(
            'absolute left-0 top-0 z-10 w-max max-w-72 rounded-sm border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md',
            !activeMark.hoverOnly && 'min-w-48',
            !held && 'pointer-events-none',
          )}
        >
          {renderReading(activeShape.code, held)}
        </div>
      )}
    </div>
  )
}
