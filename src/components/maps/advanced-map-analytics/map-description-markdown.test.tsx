import { describe, expect, it } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { MapDescriptionMarkdown } from './map-description-markdown'

const WITH_IMAGE = 'Înainte ![Sigla primăriei](https://example.com/sigla.png) după.'

describe('MapDescriptionMarkdown images', () => {
  it('draws an image by default, as the public page always has', () => {
    const { container } = render(<MapDescriptionMarkdown description={WITH_IMAGE} />)
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://example.com/sigla.png')
  })

  it('with allowImages off, shows the image’s alt text and loads nothing', () => {
    const { container } = render(<MapDescriptionMarkdown description={WITH_IMAGE} allowImages={false} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[src]')).toBeNull()
    expect(screen.getByText(/Sigla primăriei/)).toBeInTheDocument()
  })

  it('with allowImages off, an image without alt text leaves nothing', () => {
    const { container } = render(<MapDescriptionMarkdown description="Text ![](https://example.com/pixel.gif)" allowImages={false} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('Text')
  })
})
