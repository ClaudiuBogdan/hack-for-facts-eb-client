import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTooltipAnchor } from '@/features/statistics/components/uat-map/uat-map-tooltip-anchor'

/** The legend and list can read the same active county and point back at the map. */
export function useCountyReading(control: {
  readonly activeCode?: string
  readonly onActiveChange?: (code: string | undefined) => void
} = {}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const figureRef = useRef<HTMLDivElement>(null)
  const tooltip = useTooltipAnchor(frameRef)
  const [transient, changeTransient] = useState<string>()
  const [pinned, changePin] = useState<string>()
  const active = 'activeCode' in control ? control.activeCode : transient ?? pinned
  const held = !!pinned && active === pinned && !transient
  const reportActive = (code?: string) => {
    if (code !== active) control.onActiveChange?.(code)
  }
  const setTransient = (code?: string) => {
    changeTransient(code)
    reportActive(code ?? pinned)
  }
  const setPinned = (code?: string, { clearTransient = false } = {}) => {
    if (clearTransient) changeTransient(undefined)
    changePin(code)
    reportActive(clearTransient ? code : transient ?? code)
  }
  const dismiss = useEffectEvent((clearTransient: boolean) => {
    changePin(undefined)
    if (clearTransient) changeTransient(undefined)
    reportActive(clearTransient ? undefined : transient)
  })

  useEffect(() => {
    if (!pinned) return
    const release = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && (figureRef.current ?? frameRef.current)?.contains(event.target)) return
      dismiss(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss(true)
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
