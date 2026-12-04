import { useRef, type MouseEvent, type PointerEvent } from 'react'

/** Ignore a pointer-generated click if the press moved, left its target, or was cancelled. */
export function useCountyDragGuard(onSuppress?: () => void) {
  const press = useRef<{ id: number; x: number; y: number } | null>(null)
  const suppressClick = useRef(false)
  const trackMovement = (event: PointerEvent) => {
    const start = press.current
    if (start && start.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) suppressClick.current = true
  }
  const handlers = {
    onPointerDown(event: PointerEvent) {
      if (event.button !== 0) return
      if (press.current && press.current.id !== event.pointerId) {
        suppressClick.current = true
        return
      }
      press.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
      suppressClick.current = false
    },
    onPointerMove: trackMovement,
    onPointerLeave(event: PointerEvent) {
      if (press.current?.id !== event.pointerId) return
      press.current = null
      suppressClick.current = true
    },
    onPointerUp(event: PointerEvent) {
      trackMovement(event)
      if (press.current?.id === event.pointerId) press.current = null
    },
    onPointerCancel(event: PointerEvent) {
      if (press.current?.id !== event.pointerId) return
      press.current = null
      suppressClick.current = true
      onSuppress?.()
    },
    onClickCapture(event: MouseEvent) {
      if (suppressClick.current && event.detail > 0) {
        event.preventDefault()
        event.stopPropagation()
        onSuppress?.()
      }
    },
  }
  return { press, handlers }
}
