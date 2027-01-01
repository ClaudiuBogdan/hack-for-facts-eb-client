import { describe, expect, it } from 'vitest'
import { render } from '@/test/test-utils'
import { ErrorScene } from './error-scene'

// The ruled frame the words and the character stand in (the lattice beside it is drawn behind).
const band = () => document.querySelector('[data-error-scene] section > .max-w-6xl')

describe('ErrorScene', () => {
  it('stands on a band most of the screen tall, as the site’s error pages do', () => {
    render(<ErrorScene picture={null} title="Pagina nu există" lede="Lede" actions={null} />)

    expect(band()).toHaveClass('min-h-[70svh]')
    expect(band()).not.toHaveClass('min-h-dvh')
  })

  it('fills the screen for a tool page’s own state, so the footer starts below the fold', () => {
    render(<ErrorScene fillScreen picture={null} title="Intră în cont" lede="Lede" actions={null} />)

    expect(band()).toHaveClass('min-h-dvh')
    expect(band()).not.toHaveClass('min-h-[70svh]')
  })

  it('clips its crossing marks at the edge, so that a phone’s page does not scroll sideways', () => {
    const { container } = render(<ErrorScene picture={null} title="Pagina nu există" lede="Lede" actions={null} />)
    expect(container.querySelector('[data-error-scene]')).toHaveClass('w-full', 'overflow-x-clip')
  })

  it('puts a button with no room beside the other under it: what passes the edge is clipped, not scrolled to', () => {
    const { getByRole } = render(<ErrorScene picture={null} title="Pagina s-a rupt" lede="Lede" actions={<button type="button">Reîncarcă pagina</button>} />)
    expect(getByRole('button').parentElement).toHaveClass('@md:flex-row', '@md:flex-wrap')
  })
})
