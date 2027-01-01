import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHRISTMAS_ARRIVAL_SCRIPT } from './christmas-arrival-script'

/** A picture as the browser has it: there or on its way, displayed or not. */
function picture({ complete, displayed = true }: { readonly complete: boolean; readonly displayed?: boolean }): HTMLImageElement {
  const image = document.createElement('img')
  Object.defineProperty(image, 'complete', { value: complete, configurable: true })
  image.getClientRects = () => (displayed ? [{}] : []) as unknown as DOMRectList
  return image
}

function group(...images: readonly HTMLImageElement[]): HTMLElement {
  const node = document.createElement('div')
  node.setAttribute('data-xmas', '')
  node.append(...images)
  document.body.append(node)
  return node
}

describe('CHRISTMAS_ARRIVAL_SCRIPT', () => {
  const listen = vi.spyOn(document, 'addEventListener')
  // As the head runs it; twice, as a second visit to the landing would.
  beforeAll(() => {
    listen.mockClear()
    for (let visit = 0; visit < 2; visit += 1) new Function(CHRISTMAS_ARRIVAL_SCRIPT)()
  })
  afterAll(() => listen.mockRestore())
  beforeEach(() => document.body.replaceChildren())

  it('listens once for the document, however many visits', () => {
    expect(listen.mock.calls.map(([event]) => event)).toEqual(['load', 'error'])
  })

  it('waits for the last displayed picture of the group', () => {
    const first = picture({ complete: true })
    const last = picture({ complete: false })
    const node = group(first, last)
    first.dispatchEvent(new Event('load'))
    expect(node.getAttribute('data-xmas')).toBe('')
    Object.defineProperty(last, 'complete', { value: true })
    last.dispatchEvent(new Event('load'))
    expect(node.getAttribute('data-xmas')).toBe('in')
  })

  it('does not wait for a picture of the other theme or width, which is never downloaded', () => {
    const shown = picture({ complete: true })
    const node = group(shown, picture({ complete: false, displayed: false }))
    shown.dispatchEvent(new Event('load'))
    expect(node.getAttribute('data-xmas')).toBe('in')
  })

  it('counts a picture that failed as arrived', () => {
    const broken = picture({ complete: true })
    const node = group(broken)
    broken.dispatchEvent(new Event('error'))
    expect(node.getAttribute('data-xmas')).toBe('in')
  })

  it('leaves other pictures alone', () => {
    const other = picture({ complete: true })
    document.body.append(other)
    expect(() => other.dispatchEvent(new Event('load'))).not.toThrow()
    expect(document.querySelector('[data-xmas]')).toBeNull()
  })
})
