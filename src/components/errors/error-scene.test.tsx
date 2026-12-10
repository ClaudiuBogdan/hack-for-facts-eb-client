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
})
