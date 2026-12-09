import { useRef } from 'react'
import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRevealOnView } from '@/components/landing-skin/reveal'
import { landingArrival } from './arrival-effects'
import { CountUpValue, stopCounting } from './count-up'
import { ScrambleText, stopScrambling } from './scramble-text'

/**
 * A batch of blocks arriving together must read all its layout before it
 * writes anything. Reading a box or a computed style after a write forces the
 * engine to recalculate style and layout on the spot, once per block, inside
 * the observer callback; measured on the landing at 4x, that was 24–38 ms a
 * load and single callbacks of up to 107 ms, right when a reader starts typing.
 */

type Callback = (entries: readonly Partial<IntersectionObserverEntry>[]) => void

let observers: Callback[] = []

class ControllableObserver {
  constructor(cb: Callback) {
    observers.push(cb)
  }
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}

const ON_SCREEN = { top: 100, bottom: 200 } as DOMRectReadOnly
const BELOW_THE_FOLD = { top: 5000, bottom: 5200 } as DOMRectReadOnly

function Band({ testId }: { readonly testId: string }) {
  return (
    <div data-reveal data-testid={testId}>
      <h2>
        <ScrambleText>Buget național</ScrambleText>
      </h2>
      <p>
        <CountUpValue value={1930} digits={0} />
        <CountUpValue value={19.04} digits={2} />
      </p>
    </div>
  )
}

function Page() {
  const ref = useRef<HTMLDivElement>(null)
  useRevealOnView(ref, landingArrival)
  return (
    <div ref={ref}>
      <Band testId="first" />
      <Band testId="second" />
      <Band testId="below" />
    </div>
  )
}

/** Every read that makes the engine bring style or layout up to date, by the prototype that owns it. */
const READS: readonly [object, string][] = [
  [Element.prototype, 'getBoundingClientRect'],
  [Element.prototype, 'getClientRects'],
  [Element.prototype, 'clientWidth'],
  [Element.prototype, 'clientHeight'],
  [HTMLElement.prototype, 'offsetWidth'],
  [HTMLElement.prototype, 'offsetHeight'],
]

/** What every figure measures as: a fractional width, so a lost or rounded value shows. */
const FIGURE_BOX = { width: 42.5, height: 10, top: 0, left: 0, bottom: 10, right: 42.5, x: 0, y: 0, toJSON: () => ({}) }

let log: string[] = []
let mutations: MutationObserver | null = null
const restores: (() => void)[] = []

/** Logs a write as soon as any DOM change is pending, then the read itself. */
function noteRead(name: string) {
  if (mutations && mutations.takeRecords().length > 0) log.push('write')
  log.push(`read:${name}`)
}

beforeEach(() => {
  observers = []
  log = []
  vi.stubGlobal('IntersectionObserver', ControllableObserver)
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({ matches: false, media: query }) as MediaQueryList)
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1)
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)

  for (const [proto, name] of READS) {
    const original = Object.getOwnPropertyDescriptor(proto, name)
    if (!original) continue
    if (typeof original.value === 'function') {
      const fn = original.value as (this: Element) => unknown
      Object.defineProperty(proto, name, {
        configurable: true,
        value(this: Element) {
          noteRead(name)
          return name === 'getBoundingClientRect' ? FIGURE_BOX : fn.call(this)
        },
      })
    } else if (original.get) {
      const get = original.get
      Object.defineProperty(proto, name, {
        configurable: true,
        get(this: Element) {
          noteRead(name)
          return get.call(this)
        },
      })
    }
    restores.push(() => Object.defineProperty(proto, name, original))
  }
  const getComputedStyle = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    noteRead('getComputedStyle')
    return getComputedStyle(element, pseudo)
  })
})

afterEach(() => {
  mutations?.disconnect()
  mutations = null
  for (const restore of restores.splice(0)) restore()
  stopScrambling()
  stopCounting()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Report the three bands to the entrance observer: two on screen, one far below. */
function arriveBatch(container: HTMLElement) {
  const [first, second, below] = ['first', 'second', 'below'].map((id) => container.querySelector(`[data-testid="${id}"]`) as Element)
  mutations = new MutationObserver(() => undefined)
  mutations.observe(container, { attributes: true, childList: true, subtree: true, characterData: true })
  log = []
  observers[0]([
    { target: second, isIntersecting: true, boundingClientRect: ON_SCREEN },
    { target: below, isIntersecting: false, boundingClientRect: BELOW_THE_FOLD },
    { target: first, isIntersecting: true, boundingClientRect: ON_SCREEN },
  ])
  if (mutations.takeRecords().length > 0) log.push('write')
  return { first, second, below }
}

describe('the landing arrival', () => {
  it('reads every box and font in a batch before it writes anything', () => {
    const { container } = render(<Page />)
    arriveBatch(container)

    const firstWrite = log.indexOf('write')
    expect(firstWrite).toBeGreaterThan(0)
    // Two headings' fonts and four figures' widths, all before the first write.
    expect(log.slice(0, firstWrite).filter((entry) => entry === 'read:getComputedStyle')).toHaveLength(2)
    expect(log.slice(0, firstWrite).filter((entry) => entry === 'read:getBoundingClientRect')).toHaveLength(4)
    expect(log.slice(firstWrite).filter((entry) => entry.startsWith('read:'))).toEqual([])
  })

  it('applies the same states, delays, pinned widths and jobs as before', () => {
    const { container } = render(<Page />)
    const { first, second, below } = arriveBatch(container)

    expect([first, second, below].map((block) => block.getAttribute('data-reveal'))).toEqual(['shown', 'shown', 'pending'])
    expect([first, second].map((block) => (block as HTMLElement).style.getPropertyValue('--tpz-reveal-delay'))).toEqual(['80ms', '150ms'])
    for (const block of [first, second]) {
      const figures = [...block.querySelectorAll<HTMLElement>('[data-count]')]
      expect(figures.map((figure) => [figure.dataset.countDone, figure.style.minWidth, figure.style.display, figure.style.textAlign])).toEqual([
        ['true', '42.5px', 'inline-block', 'right'],
        ['true', '42.5px', 'inline-block', 'right'],
      ])
      expect(block.querySelector<HTMLElement>('[data-scramble]')?.dataset.scrambleDone).toBe('true')
    }
    // The block still below the fold is untouched apart from being hidden.
    expect(below.querySelector<HTMLElement>('[data-count]')?.dataset.countDone).toBeUndefined()
    expect(below.querySelector<HTMLElement>('[data-scramble]')?.dataset.scrambleDone).toBeUndefined()
  })

  it('still calls a plain arrival function with each block and its delay', () => {
    const seen: [string | null, number][] = []
    function PlainPage() {
      const ref = useRef<HTMLDivElement>(null)
      useRevealOnView(ref, (block, delay) => seen.push([block.getAttribute('data-testid'), delay]))
      return (
        <div ref={ref}>
          <Band testId="first" />
          <Band testId="second" />
          <Band testId="below" />
        </div>
      )
    }
    const { container } = render(<PlainPage />)
    arriveBatch(container)
    expect(seen).toEqual([
      ['first', 80],
      ['second', 150],
    ])
  })
})
