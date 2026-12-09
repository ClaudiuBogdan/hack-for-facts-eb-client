import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { buildGridIndex, nearestPoint } from '../stats/stats'

/**
 * The dot nearest to the pointer, within `radius` CSS px: hover with a mouse, a tap on a touch screen (a tap elsewhere
 * clears it). The hit test is a grid index, so a move looks at a few cells, not at every dot; state changes only when
 * the nearest dot changes, at most once a frame.
 */
export function useNearestDot(x: ArrayLike<number>, y: ArrayLike<number>, radius = 16) {
  const index = useMemo(() => buildGridIndex(x, y, 24), [x, y])
  const [hovered, setHovered] = useState(-1)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const find = (event: PointerEvent<Element>, reach: number): number => {
    const box = event.currentTarget.getBoundingClientRect()
    return nearestPoint(index, event.clientX - box.left, event.clientY - box.top, reach)
  }
  const handlers = {
    onPointerMove: (event: PointerEvent<Element>) => {
      if (event.pointerType === 'touch') return
      const next = find(event, radius)
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => setHovered((previous) => (previous === next ? previous : next)))
    },
    onPointerLeave: (event: PointerEvent<Element>) => {
      if (event.pointerType === 'touch') return
      cancelAnimationFrame(frame.current)
      setHovered(-1)
    },
    // A finger is wider than a mouse pointer: a larger reach, and the dot stays until the next tap.
    onPointerDown: (event: PointerEvent<Element>) => {
      if (event.pointerType !== 'touch') return
      setHovered(find(event, Math.max(radius, 28)))
    },
  }
  // A dot index from before the data changed is not this data's.
  const valid = hovered >= 0 && hovered < Math.min(x.length, y.length) ? hovered : -1
  return { hovered: valid, handlers }
}
