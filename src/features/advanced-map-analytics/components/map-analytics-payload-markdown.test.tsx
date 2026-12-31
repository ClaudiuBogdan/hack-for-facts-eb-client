import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MapAnalyticsPayloadMarkdown } from './map-analytics-payload-markdown'

describe('a note on a place', () => {
  it('is text: an image is its alt text, and one without a text leaves nothing', () => {
    const { container } = render(<MapAnalyticsPayloadMarkdown markdown={'Cifre **provizorii** ![sigla primăriei](https://example.com/sigla.png) ![](https://example.com/linie.png)'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent(/^Cifre provizorii sigla primăriei$/)
  })

  it.each([
    ['by reference', '![sigla][1]\n\n[1]: https://example.com/sigla.png'],
    ['inside a link', '[![sigla](https://example.com/sigla.png)](https://example.com/raport)'],
    ['as HTML', '<img src="https://example.com/sigla.png" alt="sigla">'],
  ])('draws no image written %s', (_form, markdown) => {
    const { container } = render(<MapAnalyticsPayloadMarkdown markdown={markdown} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('sigla')
  })

  it('keeps http(s) links as links and any other as its words', () => {
    render(<MapAnalyticsPayloadMarkdown markdown="[raportul](https://example.com/raport) [fișier](file:///raport)" />)
    expect(screen.getByRole('link', { name: 'raportul' })).toHaveAttribute('href', 'https://example.com/raport')
    expect(screen.queryByRole('link', { name: 'fișier' })).toBeNull()
    expect(screen.getByText('fișier')).toBeInTheDocument()
  })
})
