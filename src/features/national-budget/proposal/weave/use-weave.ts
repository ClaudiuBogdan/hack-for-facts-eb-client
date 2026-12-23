import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { i18n } from '@lingui/core'
import type { BudgetLine, Kind } from '../api/proposal'
import { buildFlow, type Band, type Bundle, type Chart } from '../flow-layout'
import { moveBands, numeralFont, paint, paintSelection } from './paint'

export type Focus = Band | Bundle
const partsOf = (focus: Focus) => ('parts' in focus ? focus.parts : [focus])

// Clear hits are immediate. Only a crossing or a gap needs a little leeway.
export const CROSSING = 48
const GAP = 155

type Painted = {
  readonly chart: Chart
  readonly unit: { readonly x: number; readonly y: number }
}

export function useWeave(axis: Kind, item?: BudgetLine) {
  const stage = useRef<HTMLDivElement>(null)
  const art = useRef<HTMLCanvasElement>(null)
  const first = useRef<HTMLCanvasElement>(null)
  const second = useRef<HTMLCanvasElement>(null)
  const transition = useRef<HTMLCanvasElement>(null)
  const last = useRef<Chart | undefined>(undefined)
  const front = useRef<HTMLCanvasElement | null>(null)
  const [result, setResult] = useState<Painted>()
  const [focus, setFocus] = useState<Focus>()
  const held = useRef<Focus | undefined>(undefined)
  const pending = useRef<{ readonly next: Focus | undefined; readonly timer: number } | undefined>(undefined)
  const locale = i18n.locale

  // Keyboard focus and presses change the trace at once.
  const trace = useCallback((next?: Focus) => {
    window.clearTimeout(pending.current?.timer)
    pending.current = undefined
    held.current = next
    setFocus(next)
  }, [])
  // Returning to the current strand cancels a pending change.
  const aim = useCallback(
    (next?: Focus, wait = next ? 0 : GAP) => {
      const target = pending.current ? pending.current.next : held.current
      if (target === next && (wait || !pending.current)) return
      if (!wait) return trace(next)
      window.clearTimeout(pending.current?.timer)
      pending.current = held.current === next ? undefined : { next, timer: window.setTimeout(() => trace(next), wait) }
    },
    [trace],
  )

  useEffect(() => {
    const holder = stage.current!
    const canvas = art.current!
    const overlays = [first.current!, second.current!]
    const animation = transition.current!
    let frame = 0
    let stale = false
    let cancel: (() => void) | undefined
    let dimensions = ''
    function render() {
      if (stale) return
      const w = holder.clientWidth
      const h = holder.clientHeight
      if (!w || !h) return
      const size = [w, h, window.devicePixelRatio].join('-')
      if (dimensions === size) return
      dimensions = size
      cancel?.()
      const prev = last.current
      const chart = buildFlow(w, h, axis, item)
      for (const overlay of overlays) {
        overlay.removeAttribute('data-on')
        overlay.width = overlay.height = 1
      }
      trace()
      try {
        const unit = paint(canvas, chart)
        setResult({ chart, unit })
        last.current = chart
        if (
          prev &&
          Math.abs(prev.w - w) < 10 &&
          (prev.left.axis !== axis || prev.item !== item) &&
          !document.hidden &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
          cancel = moveBands(animation, prev, chart)
        }
      } catch {
        // Blocked canvas or a low-memory device. Leave the HTML total, links and exact table available.
        last.current = undefined
        setResult(undefined)
      }
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(render)
    }
    const observer = new ResizeObserver(schedule)
    // The mask uses a canvas-only typeface. Wait for this font specifically, independently
    // of unrelated assets and charts on other routes.
    function start() {
      if (stale) return
      observer.observe(holder)
      window.addEventListener('resize', schedule)
      schedule()
    }
    void document.fonts.load(`900 600px ${numeralFont}`, '0123456789').then(start, start)
    return () => {
      stale = true
      cancelAnimationFrame(frame)
      cancel?.()
      window.clearTimeout(pending.current?.timer)
      pending.current = undefined
      held.current = undefined
      observer.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [axis, item, locale, trace])

  const current = result?.chart.item === item && result?.chart.left.axis === axis ? result : undefined
  const chart = current?.chart
  // A delayed change can arrive just after the chart it belongs to was replaced.
  const shown = focus && chart?.bands.includes(partsOf(focus)[0]) ? focus : undefined
  useLayoutEffect(() => {
    if (!chart) return
    const a = first.current!
    const b = second.current!
    // Keep alternating on rapid re-entry, even while the old layer is fading out.
    const active = front.current
    const next = active === a ? b : a
    if (shown) {
      paintSelection(next, chart, partsOf(shown))
      next.setAttribute('data-on', '')
      front.current = next
    }
    active?.removeAttribute('data-on')
  }, [chart, shown])
  return { stage, art, first, second, transition, chart, unit: current?.unit, focus: shown, trace, aim }
}
