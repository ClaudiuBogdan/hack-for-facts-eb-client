import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { CountyDrawing, CountyOutline, type CountyMark, type CountyPathContent } from '@/components/maps/county/county-drawing'
import { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  STEP_BG,
  STEP_FILL,
  STEP_STROKE,
  STEP_TEXT,
  COUNTY_MAP_WIDTH,
  type CountyScale,
} from '@/features/statistics/lib/county-map'
import { cn } from '@/lib/utils'
import {
  countyName,
  hubLayerDecimals,
  hubLayerScale,
  missingCounties,
  rankCounties,
  type HubCountyLayer,
  type HubCountyValue,
} from '../../lib/hub-counties'
import { describeAgainstNational, formatHubValue, formatHubValueText, isAdditiveUnit } from '../../lib/hub-format'

/**
 * The INS hub's county map, over company figures: a plain-SVG choropleth
 * keyed by the county code, a readout above it and the stepped legend below.
 *
 * The readout above the map is the country's figure and stays so: a county
 * under the pointer, under focus or tapped is read in a tooltip by its label
 * (its figure, its place among the 42, how it compares with Romania), so
 * moving across the map never moves the map (owner, 28 November 2026). The legend
 * prints the four values that part the five equal-count steps, the country as a
 * dashed tick for a rate and the active county as a solid one. A county with
 * no figure is hatched and named, never zero.
 *
 * On a touch screen the first tap shows a county and the second opens it — a
 * map read by tapping would otherwise leave the page on every look. A county
 * opens its companies in the analysis (`countyLink`).
 *
 * The geometry and the colour steps are the INS maps' (`statistics/lib/
 * county-map`).
 */

/** One map per page: a fixed id keeps `url(#…)` free of the characters `useId` produces. */
const NO_DATA_PATTERN = 'company-county-no-data'

export function CompanyCountyMap({
  layer,
  legend,
  countyLink,
  className,
  activeCode,
  onActiveChange,
}: {
  readonly layer: HubCountyLayer
  /** What the colour means and when, for the legend and the SVG's name. */
  readonly legend: string
  /** A county's address in the companies analysis. */
  readonly countyLink: (code: string) => Record<string, unknown>
  readonly className?: string
  readonly activeCode?: string
  readonly onActiveChange?: (code: string | undefined) => void
}) {
  // The shapes come as the map nears the screen (a screen ahead): a map below the fold is none of the page's first load.
  const geo = useCountyMapGeometry({ placeholderClassName: 'motion-reduce:animate-none', errorClassName: 'absolute inset-0 overflow-auto' })
  const shapes = geo.isError ? undefined : geo.data
  const scale = useMemo(() => hubLayerScale(layer), [layer])
  const byCode = useMemo(() => new Map(layer.values.map((county) => [county.code, county])), [layer.values])
  const ranks = useMemo(() => new Map(rankCounties(layer.values).map((county, index) => [county.code, index + 1])), [layer.values])
  const [pinned, setPinned] = useState<string>()
  const pointerType = useRef('mouse')
  // The county the keyboard is on: a mouse passing over the map and off it gives the outline back to it.
  const focused = useRef<string | undefined>(undefined)
  const mapRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const tooltipId = useId()
  const [renderedWidth, setRenderedWidth] = useState<number>()

  // A tapped county stays shown until the next tap off the map and its tooltip (the readout and the legend
  // included); a phone that does not focus links on tap (Safari) never blurs it.
  useEffect(() => {
    if (!pinned) return
    const release = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && mapRef.current?.contains(event.target)) return
      setPinned(undefined)
      onActiveChange?.(undefined)
    }
    document.addEventListener('pointerdown', release)
    return () => document.removeEventListener('pointerdown', release)
  }, [pinned, onActiveChange])

  // Codes keep one on-screen size whatever width the map is drawn at.
  useEffect(() => {
    const node = svgRef.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setRenderedWidth(entry.contentRect.width)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [shapes])

  const digits = hubLayerDecimals(layer)
  const countyMark = (code: string): CountyMark => {
    const county = byCode.get(code)
    if (!county) return { name: t`${countyName(code)}: fără valoare`, labelClass: 'fill-muted-foreground', labelHalo: 'stroke-muted', hoverOnly: true }
    const step = scale.stepOf(county.value)
    return {
      name: `${countyName(code)}: ${formatHubValueText(county.value, layer.unit, digits)}`,
      fillClass: STEP_FILL[step],
      labelClass: STEP_TEXT[step],
      labelHalo: STEP_STROKE[step],
    }
  }
  const marks = new Map(shapes?.counties.map(({ code }) => [code, countyMark(code)]))
  const active = activeCode ? shapes?.counties.find((shape) => shape.code === activeCode) : undefined
  const hoverOnly = (event: PointerEvent, code: string | undefined) => {
    if (event.pointerType !== 'touch') onActiveChange?.(code)
  }
  const release = () => {
    setPinned(undefined)
    onActiveChange?.(undefined)
  }

  const renderCounty = ({ code, mark, path }: CountyPathContent) => {
    const pointer = {
      onPointerEnter: (event: PointerEvent) => hoverOnly(event, code),
      onPointerLeave: (event: PointerEvent) => hoverOnly(event, focused.current),
    }
    return mark.hoverOnly ? (
      <g key={code} {...pointer}>{path}</g>
    ) : (
      <Link
        key={code}
        to="/companies/analytics"
        search={countyLink(code)}
        onPointerDown={(event) => {
          pointerType.current = event.pointerType
        }}
        {...pointer}
        onFocus={() => {
          focused.current = code
          onActiveChange?.(code)
        }}
        onBlur={(event) => {
          focused.current = undefined
          // Chrome on Android focuses the tooltip's link on the tap
          // that follows; clearing here would take it away before its click.
          if (event.relatedTarget instanceof Node && document.getElementById(tooltipId)?.contains(event.relatedTarget)) return
          release()
        }}
        onClick={(event) => {
          // A keyboard activation (`detail` 0) or a mouse click opens
          // the county; a first tap only shows it, and a second tap
          // opens it while it is still the one shown.
          const type = (event.nativeEvent as Partial<globalThis.PointerEvent>).pointerType || pointerType.current
          if (event.detail === 0 || type !== 'touch' || (pinned === code && activeCode === code)) return
          event.preventDefault()
          setPinned(code)
          onActiveChange?.(code)
        }}
        className="cursor-pointer outline-hidden"
        aria-label={mark.name}
        aria-describedby={activeCode === code ? tooltipId : undefined}
      >
        {path}
      </Link>
    )
  }

  return (
    <figure className={cn('w-full', className)}>
      <NationalReadout layer={layer} digits={digits} />
      <div ref={mapRef} className="relative mt-4 aspect-[640/454] w-full">
        {shapes ? (
          <CountyDrawing
            ref={svgRef}
            geometry={shapes}
            label={legend}
            renderedWidth={renderedWidth}
            outlines={active && <CountyOutline shape={active} />}
            marks={marks}
            active={activeCode}
            patternId={NO_DATA_PATTERN}
            pathTitles
            dimInactive
            renderCounty={renderCounty}
            onClick={(event) => {
              if (event.target === event.currentTarget) release()
            }}
          />
        ) : geo.fallback}
        {active && shapes ? (
          <CountyTooltip
            id={tooltipId}
            layer={layer}
            code={active.code}
            county={byCode.get(active.code)}
            rank={ranks.get(active.code)}
            pinned={pinned !== undefined && pinned === active.code}
            digits={digits}
            countyLink={countyLink}
            at={[(active.label[0] / COUNTY_MAP_WIDTH) * 100, (active.label[1] / shapes.height) * 100]}
            mapWidth={renderedWidth}
            onLeave={release}
          />
        ) : null}
      </div>
      <figcaption className="mt-6">
        <CountyLegend layer={layer} scale={scale} title={legend} active={activeCode ? byCode.get(activeCode) : undefined} digits={digits} />
      </figcaption>
    </figure>
  )
}

/** The country's figure over the map, at rest and always: the readout never changes, so the map never moves. */
function NationalReadout({ layer, digits }: { readonly layer: HubCountyLayer; readonly digits: number }) {
  const formatted = formatHubValue(layer.national, layer.unit, { digits })
  return (
    <div>
      {/* A place, in words: plain text, not a mono capital line. */}
      <p className="text-xs leading-relaxed text-muted-foreground">{t`România`}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums tracking-tight text-foreground sm:mt-1 sm:text-3xl">
        {formatted.value}
        {formatted.unit ? (
          <>
            {' '}
            <span className="text-base font-medium tracking-normal text-muted-foreground">{formatted.unit}</span>
          </>
        ) : null}
      </p>
    </div>
  )
}

/** The room between a county's label and its tooltip, in the measurement and in the box's transform alike. */
const TOOLTIP_GAP_PX = 12

/**
 * A county as the pointer, focus or a tap finds it: its figure, its place among the counties and how it
 * compares with the country, in a box by its label, kept inside the map: above the label where the box fits
 * between it and the map's top, else below. The box is measured, as its height changes with the words, the
 * width and the link a tap adds; a fixed threshold let it climb over the readout on a phone (Codex review). The
 * pointer passes through it to the counties beneath; after a tap, its link to the county's companies takes the
 * next tap, and focus leaving that link lets the county go.
 */
function CountyTooltip({
  id,
  layer,
  code,
  county,
  rank,
  pinned,
  digits,
  countyLink,
  at,
  mapWidth,
  onLeave,
}: {
  readonly id: string
  readonly layer: HubCountyLayer
  readonly code: string
  readonly county: HubCountyValue | undefined
  readonly rank: number | undefined
  readonly pinned: boolean
  readonly digits: number
  readonly countyLink: (code: string) => Record<string, unknown>
  /** The county's label point, in per cent of the map's width and height. */
  readonly at: readonly [number, number]
  /** The map's drawn width: a resize while a county is shown places its box again. */
  readonly mapWidth: number | undefined
  readonly onLeave: () => void
}) {
  const formatted = county ? formatHubValue(county.value, layer.unit, { digits }) : null
  // The INS map's wording, so the two hubs read the same in every language.
  const total = layer.values.length
  const caption = county && rank ? t`${countyName(county.code)} · locul ${rank} din ${total}` : countyName(code)
  const note = county ? describeAgainstNational(county.value, layer.national, layer.unit, digits) : null
  const box = useRef<HTMLDivElement>(null)
  const [above, setAbove] = useState(true)
  const labelY = at[1]
  // Before the paint, so the box is never seen on the wrong side.
  useLayoutEffect(() => {
    const node = box.current
    const map = node?.parentElement
    if (!node || !map) return
    const label = (labelY / 100) * map.clientHeight
    const fitsAbove = label - TOOLTIP_GAP_PX - node.offsetHeight >= 0
    const fitsBelow = label + TOOLTIP_GAP_PX + node.offsetHeight <= map.clientHeight
    setAbove(fitsAbove || (!fitsBelow && label > map.clientHeight / 2))
  }, [labelY, code, pinned, mapWidth])
  return (
    <div
      ref={box}
      id={id}
      className="pointer-events-none absolute z-10 w-60 max-w-full rounded-sm border bg-popover px-3 py-2 text-popover-foreground shadow-md"
      style={{
        left: `clamp(0px, calc(${at[0].toFixed(2)}% - 7.5rem), calc(100% - 15rem))`,
        top: `${at[1].toFixed(2)}%`,
        transform: above ? `translateY(calc(-100% - ${TOOLTIP_GAP_PX}px))` : `translateY(${TOOLTIP_GAP_PX}px)`,
      }}
    >
      <p className="text-xs leading-relaxed text-muted-foreground">{caption}</p>
      {formatted ? (
        <p className="text-lg font-semibold tabular-nums tracking-tight text-foreground">
          {formatted.value}
          {formatted.unit ? (
            <>
              {' '}
              <span className="text-sm font-medium tracking-normal text-muted-foreground">{formatted.unit}</span>
            </>
          ) : null}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t({ message: 'Fără valoare', context: 'county map readout' })}</p>
      )}
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      {pinned && county ? (
        <Link
          to="/companies/analytics"
          search={countyLink(county.code)}
          onBlur={onLeave}
          className="pointer-events-auto mt-1 inline-flex min-h-8 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          <Trans>Firmele județului</Trans> →
        </Link>
      ) : null}
    </div>
  )
}

/**
 * Five equal-width steps with the values that part them beneath, the
 * country's rate as a dashed tick and the active county as a solid one.
 * Equal-count steps have unequal ranges, so the boundaries are printed, not
 * implied: as the landing's budget map prints them (owner, 25 November
 * 2026), one value under each join between two colours, in the page's sans,
 * without the ends — the ranking beside the map names the extremes.
 */
function CountyLegend({
  layer,
  scale,
  title,
  active,
  digits,
}: {
  readonly layer: HubCountyLayer
  readonly scale: CountyScale
  readonly title: string
  readonly active: HubCountyValue | undefined
  readonly digits: number
}) {
  // The joins only: the first threshold opens step two, the last opens step five.
  const joins = scale.thresholds.slice(-(STEP_BG.length - 1))
  const labels = joins.map((value) => formatHubValue(value, layer.unit, { digits }).value)
  // Seven-figure values collide on a phone; there every other one drops a line.
  const stagger = Math.max(...labels.map((label) => label.length)) > 6
  const national = isAdditiveUnit(layer.unit) ? null : scale.positionOf(layer.national)
  const activeAt = active ? scale.positionOf(active.value) : null
  const missing = missingCounties(layer)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {/* What the map shows, as a sentence in the page's own type. */}
        <p className="text-xs leading-relaxed text-muted-foreground">{title}</p>
        {missing.length > 0 ? (
          <span className="flex items-center gap-2">
            <svg width="16" height="10" className="block shrink-0" aria-hidden="true">
              <rect width="16" height="10" fill={`url(#${NO_DATA_PATTERN})`} />
            </svg>
            {/* Named, not only counted: a hatched county cannot be focused or tapped. */}
            <span className="text-xs leading-relaxed text-muted-foreground">
              {plural(missing.length, {
                one: 'un județ fără valoare',
                few: '# județe fără valoare',
                other: '# de județe fără valoare',
              })}
              : {missing.map(countyName).join(', ')}
            </span>
          </span>
        ) : null}
      </div>
      <div className="max-w-lg" aria-hidden="true">
        {national !== null ? (
          <div className="relative mb-1.5 h-3">
            <span
              className={cn(
                'absolute top-0 whitespace-nowrap text-xs leading-none text-foreground',
                // A national figure past the counties' range sits at an end; its label stays over the bar.
                national < 0.1 ? 'translate-x-0' : national > 0.9 ? '-translate-x-full' : '-translate-x-1/2',
              )}
              style={{ left: `${(national * 100).toFixed(2)}%` }}
            >
              {t`România`}
            </span>
          </div>
        ) : null}
        <div className="relative">
          <div className="flex h-2.5 gap-px">
            {STEP_BG.map((step) => (
              <span key={step} className={cn('flex-1', step)} />
            ))}
          </div>
          {national !== null ? <span className="absolute -inset-y-1 border-l border-dashed border-foreground" style={{ left: `${(national * 100).toFixed(2)}%` }} /> : null}
          {activeAt !== null ? (
            <span className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 bg-foreground transition-[left] duration-150" style={{ left: `${(activeAt * 100).toFixed(2)}%` }} />
          ) : null}
        </div>
        <div className={cn('relative mt-2 h-4', stagger && 'max-sm:h-8')}>
          {labels.map((label, index) => (
            <span
              key={index}
              className={cn(
                // Centred under its join: the steps are equal, so join k sits at k/5 of the bar.
                'absolute top-0 -translate-x-1/2 whitespace-nowrap text-xs leading-4 tabular-nums text-muted-foreground',
                stagger && index % 2 === 1 && 'max-sm:top-4',
              )}
              style={{ left: `${((index + 1) / STEP_BG.length) * 100}%` }}
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
