import { act } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { landingArrival } from '../components/arrival-effects'
import { countUpWithin, CountUpValue, stopCounting } from '../components/count-up'
import { ScrambleText, stopScrambling } from '../components/scramble-text'
import { EARLY_COUNT_SCRIPT, retireEarlyCount } from './early-count-script'

const SCREEN = 800
const frames: FrameRequestCallback[] = []
let scroll = 0
let readyState: DocumentReadyState = 'loading'
let added: [EventTarget, string, EventListenerOrEventListenerObject][] = []

/** Runs what asked for a frame, as the browser does before it draws one. */
function frame(now: number) {
  for (const callback of frames.splice(0)) callback(now)
}

/** The page as the server sends it: each block at its height down the page. */
function serve(...blocks: readonly { readonly top: number; readonly html: string }[]) {
  document.body.innerHTML = blocks.map(({ top, html }) => `<div data-reveal="true" data-top="${top}">${html}</div>`).join('')
  return Array.from(document.body.children) as HTMLElement[]
}
const figure = (value: number, digits: number, locale: 'ro' | 'en' = 'ro') => renderToString(<CountUpValue value={value} digits={digits} locale={locale} />)

/** What a reader sees of each digit: itself, or nothing, and how it is smeared. */
const seen = (block: Element) => Array.from(block.querySelectorAll<HTMLElement>('[data-slot]'), (slot) => [slot.style.visibility === 'hidden' ? '' : slot.textContent, slot.style.filter.replace(/"/g, '')])
const text = (block: Element) => seen(block).map(([character]) => character).join('')

function run({ reduced = false } = {}) {
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query }) as MediaQueryList)
  new Function(EARLY_COUNT_SCRIPT)()
}

beforeEach(() => {
  frames.length = 0
  scroll = 0
  readyState = 'loading'
  added = []
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback))
  vi.spyOn(document, 'readyState', 'get').mockImplementation(() => readyState)
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(SCREEN)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const top = Number(this.closest<HTMLElement>('[data-top]')?.dataset.top ?? 0) - scroll
    return { top, bottom: top + 40, width: 60, height: 40 } as DOMRect
  })
  for (const target of [window, document]) {
    const listen = target.addEventListener.bind(target)
    vi.spyOn(target, 'addEventListener').mockImplementation((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
      added.push([target, type, listener])
      listen(type, listener, options)
    })
  }
})

afterEach(() => {
  stopCounting()
  stopScrambling()
  for (const [target, type, listener] of added) target.removeEventListener(type, listener)
  delete window.__earlyCount
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('EARLY_COUNT_SCRIPT', () => {
  it('starts a figure on the first screen in the first frame that shows it, and ends on the true figure', () => {
    run()
    frame(0)
    const [block] = serve({ top: 600, html: figure(1929.9, 0) })
    expect(text(block)).toBe('1.930')
    frame(16)
    expect(text(block)).toBe('0')
    readyState = 'complete'
    frame(500)
    expect(text(block)).not.toBe('1.930')
    frame(1200)
    expect(text(block)).toBe('1.930')
    expect(seen(block).map(([, filter]) => filter)).toEqual(['', '', '', '', ''])
    expect(block.querySelector('.sr-only')).toHaveTextContent('1.930')
    expect(frames).toHaveLength(0)
  })

  // Each at a later time than the one before: the page's loop remembers when it last drew.
  it.each([
    [1929.9, 0, 'ro', 10_000],
    [809, 0, 'ro', 20_000],
    [19.04, 2, 'ro', 30_000],
    [1929.9, 1, 'en', 40_000],
  ] as const)('draws %s with %s decimals in %s as the page does, all the way', (value, digits, locale, start) => {
    const [early, late] = serve({ top: 0, html: figure(value, digits, locale) }, { top: 5000, html: figure(value, digits, locale) })
    vi.spyOn(performance, 'now').mockReturnValue(start)
    run()
    frame(start)
    countUpWithin(late, 0)
    for (const after of [100, 300, 600, 900, 1050, 1200]) {
      frame(start + after)
      expect(seen(early)).toEqual(seen(late))
    }
    expect(text(early)).toBe(early.querySelector('.sr-only')?.textContent)
  })

  it('leaves a figure further down to the page, and a label being read as it is', () => {
    const [label, below] = serve({ top: 700, html: renderToString(<ScrambleText>INS · 2026</ScrambleText>) }, { top: 801, html: figure(146, 0) + renderToString(<ScrambleText>MFIN</ScrambleText>) })
    run()
    frame(0)
    expect(label.querySelector<HTMLElement>('[data-scramble]')?.dataset.scrambleDone).toBe('true')
    expect(below.querySelector<HTMLElement>('[data-count]')?.dataset.countDone).toBeUndefined()
    expect(below.querySelector<HTMLElement>('[data-scramble]')?.dataset.scrambleDone).toBeUndefined()
    expect(text(below)).toBe('146')
  })

  it('waits for a figure whose digits are still arriving', () => {
    const [block] = serve({ top: 0, html: figure(146, 0) })
    const last = block.querySelectorAll('[data-slot]')[2]
    last.textContent = ''
    run()
    frame(0)
    expect(text(block)).toBe('14')
    last.textContent = '6'
    frame(16)
    expect(text(block)).toBe('0')
    readyState = 'complete'
    for (const now of [600, 1200]) frame(now)
    expect(text(block)).toBe('146')
  })

  it('looks once more when the last of the document came between two frames', () => {
    run()
    frame(0)
    const [block] = serve({ top: 0, html: figure(146, 0) })
    readyState = 'interactive'
    frame(16)
    expect(text(block)).toBe('0')
  })

  it('starts figures that are seen together one after the other, none at its value while it waits', () => {
    const [block] = serve({ top: 0, html: figure(146, 0) + figure(809, 0) })
    run()
    readyState = 'complete'
    frame(0)
    expect(text(block)).toBe('00')
    frame(50)
    const [first, second] = Array.from(block.querySelectorAll('[data-count]'), text)
    expect(Number(first)).toBeGreaterThan(0)
    expect(second).toBe('0')
    frame(600)
    const [ahead, behind] = Array.from(block.querySelectorAll('[data-count]'), text)
    expect(Number(ahead) / 146).toBeGreaterThan(Number(behind) / 809)
    frame(1200)
    expect(text(block)).toBe('146809')
    expect(frames).toHaveLength(0)
  })

  it('measures every figure before it writes to any', () => {
    const order: string[] = []
    const blocks = serve({ top: 0, html: figure(146, 0) }, { top: 100, html: figure(809, 0) })
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(() => {
      order.push(blocks.some((block) => text(block) === '0') ? 'after a write' : 'before')
      return { top: 0, bottom: 40 } as DOMRect
    })
    run()
    frame(0)
    expect(order).toEqual(['before', 'before'])
  })

  it('counts what a scroll brings before the page has its code, and nothing after', () => {
    const [first, second] = serve({ top: 1000, html: figure(146, 0) }, { top: 2000, html: figure(809, 0) })
    run()
    readyState = 'complete'
    frame(0)
    expect(frames).toHaveLength(0)
    scroll = 500
    window.dispatchEvent(new Event('scroll'))
    frame(3000)
    expect(text(first)).toBe('0')
    retireEarlyCount()
    frame(4200)
    expect(text(first)).toBe('146')
    scroll = 1500
    window.dispatchEvent(new Event('scroll'))
    expect(frames).toHaveLength(0)
    expect(text(second)).toBe('809')
  })

  it('starts nothing on a page that already has its code', () => {
    retireEarlyCount()
    serve({ top: 0, html: figure(146, 0) })
    run()
    expect(frames).toHaveLength(0)
  })

  it('still starts the first screen of a tab opened in the background, which draws its first frame late', () => {
    const [block] = serve({ top: 0, html: figure(146, 0) })
    run()
    readyState = 'complete'
    retireEarlyCount()
    expect(text(block)).toBe('146')
    frame(60_000)
    expect(text(block)).toBe('0')
  })

  it('does nothing for a reader who asked for less motion', () => {
    const [block] = serve({ top: 0, html: figure(146, 0) })
    run({ reduced: true })
    expect(frames).toHaveLength(0)
    expect(text(block)).toBe('146')
  })

  it('runs once for the document, however many visits', () => {
    run()
    run()
    expect(frames).toHaveLength(1)
  })

  it('goes on counting while React takes the page over, which changes, restarts and reports nothing', async () => {
    const page = (
      <div data-reveal>
        <CountUpValue value={1929.9} digits={0} />
        <ScrambleText>INS · 2026</ScrambleText>
      </div>
    )
    document.body.innerHTML = `<main data-top="0">${renderToString(page)}</main>`
    const main = document.body.firstElementChild as HTMLElement
    const reported = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(performance, 'now').mockReturnValue(100_300)
    run()
    frame(100_000)
    readyState = 'complete'
    frame(100_300)
    const counting = text(main)
    const slots = Array.from(main.querySelectorAll('[data-slot]'))
    const onRecoverableError = vi.fn()
    let root: Root | undefined
    await act(async () => {
      root = hydrateRoot(main, page, { onRecoverableError })
    })
    landingArrival.read(main)?.(0)
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(reported).not.toHaveBeenCalled()
    expect(Array.from(main.querySelectorAll('[data-slot]'))).toEqual(slots)
    expect(text(main)).toBe(counting)
    let before = Number(counting.replace('.', ''))
    for (const now of [100_400, 100_600, 100_800, 101_000, 101_200]) {
      frame(now)
      const value = Number(text(main).replace('.', ''))
      expect(value).toBeGreaterThan(before)
      before = value
      expect(main.querySelector('[data-scramble]')).toHaveTextContent('INS · 2026')
    }
    expect(text(main)).toBe('1.930')
    act(() => root?.unmount())
  })
})
