import { useEffect, useRef, useState } from 'react'
import { useTooltipAnchor } from '@/features/statistics/components/uat-map/uat-map-tooltip-anchor'

/** The legend and list can read the same active county and point back at the map. */
export function useCountyReading() {
  const frameRef = useRef<HTMLDivElement>(null)
  const figureRef = useRef<HTMLDivElement>(null)
  const tooltip = useTooltipAnchor(frameRef)
  const [transient, setTransient] = useState<string>()
  const [pinned, setPinned] = useState<string>()
  const active = transient ?? pinned
  const held = !!pinned && !transient

  useEffect(() => {
    if (!pinned) return
    const release = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && (figureRef.current ?? frameRef.current)?.contains(event.target)) return
      setPinned(undefined)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(undefined)
        setTransient(undefined)
      }
    }
    document.addEventListener('pointerdown', release)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', release)
      document.removeEventListener('keydown', escape)
    }
  }, [pinned])

  const pointAt = (code?: string) => {
    tooltip.followUat()
    setTransient(code)
  }
  return { frameRef, figureRef, tooltip, active, held, pinned, setPinned, pointAt, setTransient }
}
