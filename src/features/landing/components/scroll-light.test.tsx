import { render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { ScrollLight, useScrollLight } from './scroll-light'

function LandingFrame() {
  const root = useRef<HTMLDivElement>(null)
  useScrollLight(root)
  return <div ref={root}><section data-frame="hero" /><ScrollLight /></div>
}

/** The first rail's head and the trail on its vertical rule. */
const headOf = (light: HTMLElement) => light.querySelector<HTMLElement>('.tpz-light-head')!
const trailOf = (light: HTMLElement) => light.querySelector<HTMLElement>('.tpz-light-trail-v')!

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
  expect(trailOf(light).style.transform).toContain('* -1)')
})

it('reverses during a fade and keeps painting until the renewed fade ends', () => {
  vi.useFakeTimers()
  let frame: FrameRequestCallback | undefined
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1 })
  vi.stubGlobal('scrollY', 0)
  vi.stubGlobal('innerHeight', 800)
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(8800)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() =>
    DOMRect.fromRect({ y: -window.scrollY, height: 8800, width: 390 }),
  )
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

  scroll(1200)
  vi.advanceTimersByTime(450)
  expect(light).toHaveClass('is-idle')
  paint()
  scroll(50)
  expect(light).not.toHaveClass('is-idle')
  expect(headOf(light).style.transform).toContain('translate3d(0.0px, 55.0px, 0)')
  expect(trailOf(light).style.transform).toContain('* -1)')

  vi.advanceTimersByTime(330) // Past the original fade deadline.
  expect(light).toHaveClass('is-idle')
  paint()
  expect(frame).toBeDefined()
  vi.advanceTimersByTime(450)
  paint()
  expect(frame).toBeUndefined()
})

it('writes each part its own transform and opacity, and none of the per-frame values on the host or the rails', () => {
  vi.useFakeTimers()
  let frame: FrameRequestCallback | undefined
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1 })
  vi.stubGlobal('scrollY', 0)
  vi.stubGlobal('innerHeight', 800)
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(8800)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() =>
    DOMRect.fromRect({ y: -window.scrollY, height: 8800, width: 390 }),
  )
  const { container } = render(<LandingFrame />)
  const light = container.querySelector<HTMLElement>('.tpz-light')!
  vi.stubGlobal('scrollY', 400)
  window.dispatchEvent(new Event('scroll'))
  frame?.(performance.now())

  // A custom property on the host or a rail restyles every part below it on
  // every frame. Only the claim, which the host's own opacity reads, is left.
  const custom = (element: HTMLElement) => Array.from(element.style).filter((name) => name.startsWith('--') && name !== '--sp-claim' && name !== '--sp-rot-h')
  expect(custom(light)).toEqual([])
  for (const rail of Array.from(light.children) as HTMLElement[]) expect(custom(rail)).toEqual([])
  const parts = Array.from(light.querySelectorAll<HTMLElement>('span'))
  expect(parts).toHaveLength(12)
  for (const part of parts) expect(part.style.transform).not.toBe('')
  // Progress 400 / 8000 puts the head 40px down the viewport, 440px into the page.
  expect(headOf(light).style.transform).toContain('translate3d(0.0px, 440.0px, 0)')
})
