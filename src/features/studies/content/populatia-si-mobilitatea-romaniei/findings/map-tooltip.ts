import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { tooltipPosition } from '@/components/maps/uat/uat-map-placement'
import { GRID } from './map-style'

export interface Names {
  readonly name: readonly string[]
  readonly kind: string
  readonly county: readonly string[]
  readonly countyOf: readonly number[]
}

let namesRequest: Promise<Names> | null = null

export function loadNames(): Promise<Names> {
  namesRequest ??= import('./d01.morph.names').then(
    (module) => ({ name: module.NAMES.split('|'), kind: module.NAME_KINDS, county: module.NAME_COUNTIES, countyOf: module.NAME_COUNTY_OF }),
    (error: unknown) => {
      namesRequest = null
      throw error
    },
  )
  return namesRequest
}

/** The names, and the call that asks for them on a first touch. */
export function useNames(): { readonly names: Names | null; readonly request: () => void } {
  const [names, setNames] = useState<Names | null>(null)
  const request = () => {
    if (!names) loadNames().then(setNames, () => undefined)
  }
  return { names, request }
}

/**
 * Places a tooltip beside a grid point, after layout and straight on the
 * element: moving it renders nothing. `content` is anything that changes its size.
 */
export function useTooltipPlacement(
  box: RefObject<HTMLElement | null>,
  x: number,
  y: number,
  content: unknown,
): RefObject<HTMLDivElement | null> {
  const tooltipRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const tooltip = tooltipRef.current
    const frame = box.current
    if (!tooltip || !frame) return
    const width = frame.clientWidth
    const height = frame.clientHeight
    const scale = width / GRID.width
    const anchor = { x: x * scale, y: y * scale }
    const size = { width: tooltip.offsetWidth, height: tooltip.offsetHeight }
    const at = tooltipPosition({
      anchor,
      size,
      frame: { width, height },
    })
    // On phones the shared map placement can extend over the legend.
    // Here the legend contains buttons, so flip above the UAT near the bottom.
    const gap = at.y - anchor.y
    const top = at.y + size.height > height && gap > 0 ? Math.max(0, anchor.y - gap - size.height) : at.y
    tooltip.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(top)}px)`
  }, [box, x, y, content])
  return tooltipRef
}
