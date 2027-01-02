import { render } from '@testing-library/react'
import { act } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { landingArrival } from '../components/arrival-effects'
import { countUpWithin, CountUpValue, SmearFilters, stopCounting } from '../components/count-up'
import { ScrambleText, stopScrambling } from '../components/scramble-text'
import { EARLY_COUNT_SCRIPT, retireEarlyCount } from './early-count-script'

const SCREEN = 800
const frames: FrameRequestCallback[] = []
let scroll = 0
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
/** More of the document came: the script hears of it once the piece is in, before the next frame. */
const came = () => Promise.resolve()
/** The last of the document came. */
const loaded = () => document.dispatchEvent(new Event('DOMContentLoaded'))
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
  added = []
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback))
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
  loaded()
  for (const [target, type, listener] of added) target.removeEventListener(type, listener)
  delete window.__earlyCount
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('EARLY_COUNT_SCRIPT', () => {
  it('starts a figure on the first screen in the first frame that shows it, and ends on the true figure', async () => {
    run()
    const [block] = serve({ top: 600, html: figure(1929.9, 0) })
    await came()
    expect(text(block)).toBe('1.930')
    frame(16)
    expect(text(block)).toBe('0')
    loaded()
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
    expect(seen(early)).toEqual(seen(late))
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

  it('waits for a figure whose digits are still arriving', async () => {
    const [block] = serve({ top: 0, html: figure(146, 0) })
    const last = block.querySelectorAll('[data-slot]')[2]
    last.textContent = ''
    run()
    frame(0)
    expect(text(block)).toBe('14')
    last.textContent = '6'
    await came()
    frame(16)
    expect(text(block)).toBe('0')
    loaded()
    for (const now of [600, 1200]) frame(now)
    expect(text(block)).toBe('146')
  })

  it('looks once more when the document has come', () => {
    run()
    const [block] = serve({ top: 0, html: figure(146, 0) })
    loaded()
    frame(16)
    expect(text(block)).toBe('0')
  })

  it('asks for a frame only when more of a figure has come, so the page is not laid out piece by piece', async () => {
    run()
    serve({ top: 0, html: '<p>before the figures</p>' })
    await came()
    expect(frames).toHaveLength(0)
    const [below] = serve({ top: 2000, html: figure(146, 0) })
    await came()
    expect(frames).toHaveLength(1)
    frame(0)
    below.insertAdjacentHTML('afterend', '<p>after them</p>')
    await came()
    expect(frames).toHaveLength(0)
  })

  it('makes its number format after the first drawn frame', () => {
    const [block] = serve({ top: 0, html: figure(19.04, 2) })
    const format = vi.spyOn(Intl, 'NumberFormat')
    run()
    frame(0)
    expect(text(block)).toBe('0,00')
    expect(format).not.toHaveBeenCalled()
    format.mockRestore()
    frame(200)
    expect(text(block)).not.toBe('0,00')
  })

  it('starts figures that are seen together one after the other, none at its value while it waits', () => {
    const [block] = serve({ top: 0, html: figure(146, 0) + figure(809, 0) })
    run()
    loaded()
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

  it('stands at zero while it waits its turn where the page starts it, too', () => {
    const [block] = serve({ top: 0, html: figure(1929.9, 0) })
    vi.spyOn(performance, 'now').mockReturnValue(50_000)
    countUpWithin(block, 300)
    expect(text(block)).toBe('0')
    frame(50_100)
    expect(text(block)).toBe('0')
    frame(50_700)
    expect(Number(text(block).replace('.', ''))).toBeGreaterThan(0)
    frame(51_500)
    expect(text(block)).toBe('1.930')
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
    loaded()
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
    loaded()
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
    serve({ top: 0, html: figure(146, 0) })
    run()
    run()
    expect(frames).toHaveLength(1)
  })

  it('leaves a figure that changes while it counts at its new value', async () => {
    const page = (value: number) => <CountUpValue value={value} digits={0} />
    document.body.innerHTML = `<main data-top="0">${renderToString(page(146))}</main>`
    const main = document.body.firstElementChild as HTMLElement
    loaded()
    run()
    frame(0)
    frame(300)
    expect(text(main)).not.toBe('146')
    let root: Root | undefined
    await act(async () => {
      root = hydrateRoot(main, page(146))
    })
    act(() => root?.render(page(147)))
    frame(1200)
    expect(text(main)).toBe('147')
    act(() => root?.unmount())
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
    loaded()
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

describe('SmearFilters', () => {
  const page = (
    <div data-reveal>
      <SmearFilters />
      <CountUpValue value={1929.9} digits={0} />
    </div>
  )
  /** Renders with `globalThis.window` removed, as the server does. */
  const serverHtml = () => {
    const realWindow = globalThis.window
    Reflect.deleteProperty(globalThis, 'window')
    try {
      return renderToString(page)
    } finally {
      Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
    }
  }

  it('sends the script ahead of the figures; it starts them, takes itself out, and React redraws nothing', async () => {
    document.body.innerHTML = `<main data-top="0">${serverHtml()}</main>`
    const main = document.body.firstElementChild as HTMLElement
    const script = main.querySelector('script') as HTMLScriptElement
    expect(script.compareDocumentPosition(main.querySelector('[data-count]') as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // jsdom runs no script of the page: run as the browser would.
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({ matches: false, media: query }) as MediaQueryList)
    vi.spyOn(document, 'currentScript', 'get').mockReturnValue(script)
    new Function(script.text)()
    expect(main.querySelector('script')).toBeNull()
    frame(0)
    expect(text(main)).toBe('0')

    const figures = main.querySelector('[data-count]')
    const onRecoverableError = vi.fn()
    let root: Root | undefined
    await act(async () => {
      root = hydrateRoot(main, page, { onRecoverableError })
    })
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(main.querySelector('[data-count]')).toBe(figures)
    expect(text(main)).toBe('0')
    act(() => root?.unmount())
  })

  it('takes itself out even where the count cannot start', () => {
    document.body.innerHTML = `<main data-top="0">${serverHtml()}</main>`
    const script = document.querySelector('main script') as HTMLScriptElement
    vi.mocked(window.matchMedia).mockImplementation(() => {
      throw new Error('no media queries')
    })
    vi.spyOn(document, 'currentScript', 'get').mockReturnValue(script)
    expect(() => new Function(script.text)()).toThrow('no media queries')
    expect(document.querySelector('main script')).toBeNull()
  })

  it('draws no script in the browser, and ends the early script’s watch for figures', () => {
    const watching = vi.fn()
    window.__earlyCount = watching
    const { container } = render(page)
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('filter')).not.toBeNull()
    expect(watching).toHaveBeenCalledTimes(1)
  })
})
