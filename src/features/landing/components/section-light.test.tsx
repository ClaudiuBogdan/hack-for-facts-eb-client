import { render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SECTION_LIGHT_ATTR, SectionLight, useSectionLight } from './section-light'

/**
 * The section light's values reach its parts as written `transform` and
 * `opacity`, not as custom properties on its host. A custom property on the
 * host restyles the host, both arms and all sixteen parts on every frame; a
 * part's own `transform` restyles that part alone, and only if it changed.
 */

function Landing() {
  const root = useRef<HTMLDivElement>(null)
  useSectionLight(root)
  return (
    <div ref={root}>
      <SectionLight />
      <div {...{ [SECTION_LIGHT_ATTR]: '' }} data-testid="card" />
    </div>
  )
}

let frame: FrameRequestCallback | undefined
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

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback
    return 1
  })
  vi.stubGlobal('scrollY', 0)
  vi.stubGlobal('innerHeight', 800)
  // The card spans document y 300..1500 and is 1000px wide; the root starts at the top.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.hasAttribute(SECTION_LIGHT_ATTR)) return DOMRect.fromRect({ x: 100, y: 300 - window.scrollY, width: 1000, height: 1200 })
    return DOMRect.fromRect({ x: 0, y: -window.scrollY, width: 1200, height: 4000 })
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const circuitVars = (host: HTMLElement) => Array.from(host.style).filter((name) => name.startsWith('--sl-') && name !== '--sl-on')

it('writes each part its own transform and opacity, and none of the per-frame values on the host', () => {
  const { container } = render(<Landing />)
  const host = container.querySelector<HTMLElement>('.tpz-section-light')!
  scroll(200)
  scroll(400)

  expect(host.style.getPropertyValue('--sl-on')).toBe('1')
  expect(circuitVars(host)).toEqual([])
  const head = host.querySelector<HTMLElement>('.tpz-section-head')!
  const side = host.querySelector<HTMLElement>('.tpz-lit-core.tpz-section-leg-side')!
  // The focus line (400 + 400) is 500 of the card's 1200px down: 915.8px
  // around the circuit, past the top's half (499.5), so on the side.
  expect(head.style.transform).toBe('translate3d(0.5px, 416.8px, 0)')
  expect(side.style.transform).toContain('scaleY(calc(')
  expect(side.style.opacity).toBe('1')
})

it('writes nothing on a frame that moves nothing', () => {
  const { container } = render(<Landing />)
  const host = container.querySelector<HTMLElement>('.tpz-section-light')!
  scroll(200)
  scroll(400)
  const setProperty = vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty')
  // The velocity decays over the frames after the wheel stops, but the
  // circuit has nowhere to go: the same values, so not a single write.
  paint()
  paint()
  expect(frame).toBeDefined()
  expect(setProperty).not.toHaveBeenCalled()
  expect(host.querySelector<HTMLElement>('.tpz-section-head')!.style.transform).toBe('translate3d(0.5px, 416.8px, 0)')
})
