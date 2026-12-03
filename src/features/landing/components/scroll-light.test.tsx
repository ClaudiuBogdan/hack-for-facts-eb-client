import { render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { ScrollLight, useScrollLight } from './scroll-light'

function LandingFrame() {
  const root = useRef<HTMLDivElement>(null)
  useScrollLight(root)
  return <div ref={root}><section data-frame="hero" /><ScrollLight /></div>
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('uses the measured height through a scroll and stops painting after the fade', () => {
  vi.useFakeTimers()
  let frame: FrameRequestCallback | undefined
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1 })
  const height = vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(8000)
  const { container } = render(<LandingFrame />)
  const light = container.querySelector<HTMLElement>('.tpz-light')!
  const paint = () => {
    const callback = frame
    frame = undefined
    callback?.(performance.now())
  }
  const scroll = (y: number) => {
    vi.stubGlobal('scrollY', y)
    window.dispatchEvent(new Event('scroll'))
    paint()
  }

  height.mockClear()
  scroll(3000)
  scroll(100)
  expect(light.classList.contains('is-idle')).toBe(false)
  expect(height).not.toHaveBeenCalled()
  vi.advanceTimersByTime(800)
  paint()
  expect(light.classList.contains('is-idle')).toBe(true)
  expect(frame).toBeUndefined()

  window.dispatchEvent(new Event('resize'))
  expect(height).toHaveBeenCalled()
  scroll(50)
  expect(light.style.getPropertyValue('--sp-dir')).toBe('-1')
})
