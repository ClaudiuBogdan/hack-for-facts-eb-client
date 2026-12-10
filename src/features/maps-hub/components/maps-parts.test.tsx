import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@/test/test-utils'
import { DotLoader, IconAction, MENU_TOUCH, SaveMark, TOUCH, VisibilityMark, When } from './maps-parts'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('VisibilityMark', () => {
  it('names visibility in words with a decorative shape', () => {
    render(<VisibilityMark visibility="unlisted" />)
    // The source text; Romanian through the catalogue.
    const mark = screen.getByText('Unlisted')
    expect(mark).toBeInTheDocument()
    const shape = mark.querySelector('[aria-hidden="true"]')
    expect(shape).not.toBeNull()
    expect(shape).toHaveClass('rounded-full')
    expect(mark.className).not.toMatch(/\bbg-/)
  })

  it('never shows the raw value', () => {
    const { container } = render(
      <>
        <VisibilityMark visibility="private" />
        <VisibilityMark visibility="public" />
      </>,
    )
    expect(container).toHaveTextContent('PrivatePublic')
    expect(container.textContent).not.toMatch(/private|public/)
  })
})

describe('SaveMark', () => {
  it('says where the work stands, with a check once saved', () => {
    const { container, rerender } = render(<SaveMark state="saved" />)
    expect(screen.getByText('Saved')).toBeInTheDocument()
    expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull()

    rerender(<SaveMark state="failed" />)
    expect(screen.getByText('Not saved')).toBeInTheDocument()
    expect(container.querySelector('svg')).toBeNull()
    expect(container.querySelector('span[aria-hidden="true"]')).toHaveClass('bg-status-blocked-fg')
  })

  it('says unsaved changes in short as „unsaved”', () => {
    const { rerender } = render(<SaveMark state="dirty" />)
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    rerender(<SaveMark state="dirty" short />)
    expect(screen.getByText('Unsaved')).toBeInTheDocument()
  })

  it('names every state', () => {
    for (const [state, name] of [
      ['draft-empty', 'Draft'],
      ['draft', 'Unsaved'],
      ['saving', 'Saving…'],
    ] as const) {
      const { unmount } = render(<SaveMark state={state} />)
      expect(screen.getByText(name)).toBeInTheDocument()
      unmount()
    }
  })
})

describe('DotLoader', () => {
  it('is a status with its label and three dots, never a spinner', () => {
    render(<DotLoader label="Loading maps…" />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading maps…')
    expect(status.querySelectorAll('[aria-hidden="true"] > span')).toHaveLength(3)
    expect(status.querySelector('svg')).toBeNull()
  })
})

describe('IconAction', () => {
  it('is named by its label and 44 px on touch', () => {
    render(
      <IconAction label="Delete „Map 1”" tooltip="Delete">
        <svg aria-hidden="true" />
      </IconAction>,
    )
    const button = screen.getByRole('button', { name: 'Delete „Map 1”' })
    expect(button).toHaveAttribute('type', 'button')
    expect(button).toHaveClass('size-11', 'md:size-9')
  })

  it('gives a link it wraps no button type', () => {
    render(
      <IconAction label="Open the public map" asChild>
        <a href="/maps/public/x">
          <svg aria-hidden="true" />
        </a>
      </IconAction>,
    )
    const link = screen.getByRole('link', { name: 'Open the public map' })
    expect(link).not.toHaveAttribute('type')
    expect(link).toHaveClass('size-11', 'md:size-9')
  })
})

describe('touch sizes', () => {
  it('are 44 px below their breakpoint', () => {
    expect(TOUCH).toBe('h-11 sm:h-9')
    expect(MENU_TOUCH).toBe('max-md:[&_[role=menuitem]]:min-h-11 max-md:[&_[role=menuitemradio]]:min-h-11')
  })
})

describe('When', () => {
  it('says today in words, the full date in the title and the machine date in dateTime', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date('2026-12-08T16:00:00Z'))
    const { container } = render(<When iso="2026-12-08T12:10:00Z" />)
    const time = container.querySelector('time')
    expect(time).toHaveTextContent('today, 14:10')
    expect(time).toHaveAttribute('dateTime', '2026-12-08T12:10:00Z')
    expect(time?.getAttribute('title')).toContain('2026')
  })

  it('moves to yesterday when the day turns, while it is shown', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date('2026-12-08T21:59:00Z'))
    const { container } = render(<When iso="2026-12-08T12:10:00Z" />)
    expect(container.querySelector('time')).toHaveTextContent('today, 14:10')
    act(() => {
      vi.advanceTimersByTime(2 * 60_000)
    })
    expect(container.querySelector('time')).toHaveTextContent('yesterday, 14:10')
  })

  it('reads no clock on the server', () => {
    const clock = vi.spyOn(Date, 'now')
    const html = renderToString(<When iso="2026-12-08T12:10:00Z" />)
    expect(clock).not.toHaveBeenCalled()
    expect(html).toMatch(/datetime="2026-12-08T12:10:00Z"/i)
    expect(html).not.toContain('today')
  })
})
