import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { MapViewerDescription } from './map-viewer-description'

// The measurement only: jsdom lays nothing out, so the box's heights are set here.
function setHeights({ scroll, client }: { readonly scroll: number; readonly client: number }) {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(scroll)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(client)
}

afterEach(() => vi.restoreAllMocks())

describe('MapViewerDescription', () => {
  it('offers no toggle when the text fits its three lines', () => {
    setHeights({ scroll: 60, client: 72 })
    render(<MapViewerDescription markdown="O singură frază." />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('offers „Show more" when the text runs past them, and „Show less" once opened', () => {
    setHeights({ scroll: 240, client: 72 })
    render(<MapViewerDescription markdown={'Primul paragraf.\n\nAl doilea paragraf.\n\nAl treilea.'} />)
    const toggle = screen.getByRole('button', { name: 'Show more' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('cuts at a line: three 24 px lines with no block margins, the last one faded; opened, neither', () => {
    setHeights({ scroll: 240, client: 72 })
    const { container } = render(<MapViewerDescription markdown={'Primul paragraf.\n\n## Cum se citește\n\nAl treilea.'} />)
    const box = container.querySelector('[data-description-box]')
    expect(box).toHaveClass('leading-6', 'max-h-[4.5rem]', 'overflow-hidden', 'prose-p:my-0', 'prose-h2:my-0')
    expect(box?.className).toContain('mask-image')
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(box).toHaveClass('leading-6')
    expect(box).not.toHaveClass('max-h-[4.5rem]', 'prose-p:my-0')
    expect(box?.className).not.toContain('mask-image')
  })

  it('shows a Markdown image as its alt text and requests nothing', async () => {
    setHeights({ scroll: 60, client: 72 })
    const { container } = render(<MapViewerDescription markdown="Vezi ![Harta veche](https://example.com/harta.png)." />)
    expect(await screen.findByText('Harta veche')).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
  })

  it('is shown whole, with no toggle, when not clamped', () => {
    setHeights({ scroll: 240, client: 72 })
    render(<MapViewerDescription markdown="Text lung." clamp={false} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
