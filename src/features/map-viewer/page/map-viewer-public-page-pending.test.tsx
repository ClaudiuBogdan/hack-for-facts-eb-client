import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MapViewerPublicPagePending } from './map-viewer-public-page-pending'

describe('MapViewerPublicPagePending', () => {
  it('is the page’s frame, empty, at the page’s size', () => {
    render(<MapViewerPublicPagePending />)
    expect(screen.getByRole('status')).toHaveClass('flex-1', 'min-h-90', 'md:min-h-130')
  })
})
