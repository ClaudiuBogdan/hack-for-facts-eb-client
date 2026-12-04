import type { ReactNode, SVGProps } from 'react'
import { COUNTY_MAP_WIDTH, countyLabelPixels, type ProjectedCounty } from '@/features/statistics/lib/county-map'
import type { CountyShapes } from '@/features/statistics/lib/county-shapes'
import { cn } from '@/lib/utils'
import { CountyHatchPattern } from './county-hatch-pattern'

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

export interface CountyPathContent {
  readonly code: string
  readonly mark: CountyMark
  readonly path: ReactNode
}

/** Outlines are painted after every county fill, so a neighbour cannot cover a shared edge. */
export function CountyOutline({ shape, color }: { readonly shape: ProjectedCounty; readonly color?: string }) {
  return (
    <path
      d={shape.d}
      fill="none"
      stroke={color}
      vectorEffect="non-scaling-stroke"
      strokeWidth={color === undefined ? 2 : 3}
      strokeLinejoin="round"
      className={cn('pointer-events-none', color === undefined && 'stroke-foreground')}
    />
  )
}

/** The projected drawing is shared. Each map supplies the link, checkbox or other control around a county path. */
export function CountyDrawing({
  geometry, label, renderedWidth, marks, active, outlines, patternId, missingClass,
  dimInactive = false, pathTitles = false, renderCounty, children, ...svgProps
}: {
  readonly geometry: CountyShapes
  readonly label: string
  readonly renderedWidth: number | null | undefined
  readonly marks: ReadonlyMap<string, CountyMark>
  readonly active?: string
  readonly outlines?: ReactNode
  readonly patternId: string
  readonly missingClass?: string
  readonly dimInactive?: boolean
  readonly pathTitles?: boolean
  readonly renderCounty: (county: CountyPathContent) => ReactNode
  /** Optional hit targets sit underneath the paths so a neighbour's painted area always wins. */
  readonly children?: ReactNode
} & SVGProps<SVGSVGElement>) {
  const fontSize = renderedWidth ? (countyLabelPixels(renderedWidth) * COUNTY_MAP_WIDTH) / renderedWidth : 11
  return (
    <svg
      viewBox={`0 0 ${COUNTY_MAP_WIDTH} ${geometry.height.toFixed(0)}`}
      className="block h-auto w-full touch-manipulation"
      role="group"
      aria-label={label}
      data-county-map=""
      {...svgProps}
    >
      {!missingClass && <CountyHatchPattern id={patternId} />}
      {children}
      {geometry.counties.map((shape) => {
        const code = shape.code
        const mark = marks.get(code)!
        const path = (
          <path
            d={shape.d}
            fillRule="evenodd"
            vectorEffect="non-scaling-stroke"
            strokeWidth={1}
            strokeLinejoin="round"
            fill={mark.fillClass || missingClass ? undefined : `url(#${patternId})`}
            fillOpacity={mark.opacity}
            className={cn(
              mark.fillClass ? [mark.fillClass, 'stroke-background'] : (missingClass ?? 'stroke-background'),
              dimInactive && 'transition-opacity duration-150',
              dimInactive && active && active !== code && 'opacity-45',
            )}
          >
            {pathTitles && <title>{mark.name}</title>}
          </path>
        )
        return renderCounty({ code, mark, path })
      })}
      {outlines}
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
                dimInactive && 'transition-opacity duration-150',
                dimInactive && active && active !== shape.code && 'opacity-30',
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
  )
}
