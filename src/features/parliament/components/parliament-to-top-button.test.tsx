import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PARLIAMENT_TO_TOP_AFTER_PX, ParliamentToTopButton } from './parliament-to-top-button'

/** jsdom has no layout: the scroll position is set, then announced. */
function scrollWindowTo(y: number) {
  Object.defineProperty(window, 'scrollY', { writable: true, configurable: true, value: y })
  act(() => {
    window.dispatchEvent(new Event('scroll'))
  })
}

const button = () => screen.queryByRole('button', { name: 'Înapoi sus' })

beforeEach(() => {
  // rAF-coalesced: run the frame at once in tests.
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0)
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  window.scrollTo = vi.fn()
  scrollWindowTo(0)
})

afterEach(() => {
  scrollWindowTo(0)
  vi.unstubAllGlobals()
})

describe('ParliamentToTopButton', () => {
  it('renders nothing at the top of the page', () => {
    const { container } = render(<ParliamentToTopButton />)
    expect(button()).toBeNull()
    expect(container).toBeEmptyDOMElement()
  })

  it('appears past the threshold and is unmounted again above it', () => {
    render(<ParliamentToTopButton />)
    scrollWindowTo(PARLIAMENT_TO_TOP_AFTER_PX)
    expect(button()).toBeNull()
    scrollWindowTo(PARLIAMENT_TO_TOP_AFTER_PX + 1)
    expect(button()).toBeInTheDocument()
    scrollWindowTo(100)
    expect(button()).toBeNull()
  })

  it('shows at once when the page is already scrolled (a return to a scrolled page)', () => {
    Object.defineProperty(window, 'scrollY', { writable: true, configurable: true, value: 2000 })
    render(<ParliamentToTopButton />)
    expect(button()).toBeInTheDocument()
  })

  it('carries "Înapoi sus" as its name and tooltip, fixed in the corner and off paper', () => {
    render(<ParliamentToTopButton />)
    scrollWindowTo(2000)
    const element = button()!
    expect(element).toHaveAttribute('aria-label', 'Înapoi sus')
    expect(element).toHaveAttribute('title', 'Înapoi sus')
    expect(element).toHaveAttribute('type', 'button')
    expect(element.className).toContain('fixed')
    expect(element.className).toContain('bottom-24')
    expect(element.className).toContain('print:hidden')
    // The corner at every width: no column placement, no sticky holder.
    expect(element.className).not.toContain('lg:absolute')
    expect(element.parentElement?.className ?? '').not.toContain('lg:sticky')
  })

  it('in the column placement keeps the corner below `lg` and stands beside the column from `lg`', () => {
    render(<ParliamentToTopButton placement="column" />)
    scrollWindowTo(2000)
    const element = button()!
    expect(element.className).toContain('fixed')
    expect(element.className).toContain('bottom-24')
    for (const name of ['lg:absolute', 'lg:bottom-0', 'lg:left-full', 'lg:right-auto', 'lg:ml-4']) expect(element.className).toContain(name)
    const holder = element.parentElement!
    for (const name of ['h-0', 'lg:sticky', 'lg:bottom-20', 'lg:pointer-events-none', 'print:hidden']) expect(holder.className).toContain(name)
  })

  it("scrolls to the top at once and focuses the page's h1 without scrolling", async () => {
    render(
      <main>
        <h1 tabIndex={-1}>Voturi</h1>
        <ParliamentToTopButton />
      </main>,
    )
    scrollWindowTo(2000)
    const heading = screen.getByRole('heading', { level: 1 })
    const focus = vi.spyOn(heading, 'focus')
    await userEvent.click(button()!)
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 })
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(heading).toHaveFocus()
  })

  it('focuses the heading `targetId` names when the page has two', async () => {
    render(
      <main>
        <h1 tabIndex={-1}>Parlamentul României</h1>
        <h1 id="day" tabIndex={-1}>
          Ordinea de zi
        </h1>
        <ParliamentToTopButton targetId="day" />
      </main>,
    )
    scrollWindowTo(2000)
    await userEvent.click(button()!)
    expect(screen.getByText('Ordinea de zi')).toHaveFocus()
  })
})
