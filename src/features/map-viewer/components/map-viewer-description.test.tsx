import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { MapViewerDescription, MapViewerDescriptionLine } from './map-viewer-description'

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

describe('MapViewerDescriptionLine', () => {
  function setWidths({ scroll, client }: { readonly scroll: number; readonly client: number }) {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scroll)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(client)
  }

  it('shows a one-line description that fits with no „More"', () => {
    setWidths({ scroll: 200, client: 360 })
    render(<MapViewerDescriptionLine markdown="Cheltuieli pe locuitor, 2025." onMore={vi.fn()} />)
    expect(screen.getByText('Cheltuieli pe locuitor, 2025.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
  })

  it('offers „More" when the line runs past its width', () => {
    setWidths({ scroll: 900, client: 360 })
    const onMore = vi.fn()
    render(<MapViewerDescriptionLine markdown="O singură frază, dar foarte lungă." onMore={onMore} />)
    const more = screen.getByRole('button', { name: 'More' })
    // In the description's own style: muted, not bold; full colour and underlined on hover and focus.
    expect(more).not.toHaveClass('font-medium')
    expect(more).not.toHaveClass('font-semibold')
    expect(more).toHaveClass('text-sm', 'font-normal', 'text-muted-foreground', 'hover:text-foreground', 'hover:underline', 'focus-visible:text-foreground', 'focus-visible:underline', 'focus-visible:ring-2')
    expect(more).toHaveAttribute('aria-haspopup', 'dialog')
    fireEvent.click(more)
    expect(onMore).toHaveBeenCalledOnce()
  })

  it('offers „More" when the description has more than one part, even if its line fits', () => {
    setWidths({ scroll: 200, client: 360 })
    render(<MapViewerDescriptionLine markdown={'Scurt.\n\n## Metodă\n\nMai mult text.'} onMore={vi.fn()} />)
    expect(screen.getByText('Scurt. · Metodă · Mai mult text.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'More' })).toBeInTheDocument()
  })
})
