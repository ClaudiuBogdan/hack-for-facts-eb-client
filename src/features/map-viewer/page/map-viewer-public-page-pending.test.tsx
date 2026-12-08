import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MapViewerPublicPagePending } from './map-viewer-public-page-pending'

describe('MapViewerPublicPagePending', () => {
  it('is the page’s frame, empty, at the page’s size', () => {
    render(<MapViewerPublicPagePending />)
    expect(screen.getByRole('status')).toHaveClass('flex-1', 'min-h-90', 'md:min-h-130')
  })

  it('on a phone, holds the loaded page’s title bar: full width, 45 px, the page’s ground with a bottom border', () => {
    render(<MapViewerPublicPagePending />)
    const bar = screen.getByRole('status').querySelector('[data-slot="head"]')
    expect(bar).toHaveClass('absolute', 'top-0', 'right-0', 'left-0', 'h-[45px]', 'border-b', 'bg-background', 'flex', 'items-center')
    // A title placeholder and the options button's 44 px place; the button's place is gone from `md`.
    const [title, button] = [...(bar?.children ?? [])]
    expect(title).toHaveClass('h-5', 'flex-1')
    expect(button).toHaveClass('size-11', 'md:hidden')
  })

  it('from md, keeps today’s placeholder: a title block in the top-left corner, no bar', () => {
    render(<MapViewerPublicPagePending />)
    const bar = screen.getByRole('status').querySelector('[data-slot="head"]')
    expect(bar).toHaveClass('md:top-3', 'md:right-auto', 'md:left-3', 'md:h-auto', 'md:border-0', 'md:bg-transparent', 'md:block')
    expect(bar?.firstElementChild).toHaveClass('md:h-7', 'md:w-64')
  })
})
