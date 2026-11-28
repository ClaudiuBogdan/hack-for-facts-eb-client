import { MapPin, Shapes } from 'lucide-react'
import { render, screen, within } from '@/test/test-utils'
import { describe, expect, it } from 'vitest'
import { HomeSectionNav, HomeSectionNavPending } from './home-section-nav'

/** The pinned bar: the page's name and a link to each band, numbered unless the page numbers none of them. */

const SECTIONS = [
  { id: 'judete', label: 'Județe' },
  { id: 'domenii', label: 'Domenii' },
]

describe('HomeSectionNav', () => {
  it('numbers its bands by default, each link to its anchor', () => {
    render(<HomeSectionNav title="Pagina" sections={SECTIONS} />)
    const links = within(screen.getByRole('navigation', { name: 'Secțiunile paginii' })).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['01Județe', '02Domenii'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#judete', '#domenii'])
  })

  it('leaves the numbers out when the page asks, the links unchanged', () => {
    render(<HomeSectionNav title="Pagina" sections={SECTIONS} numbered={false} />)
    const links = within(screen.getByRole('navigation', { name: 'Secțiunile paginii' })).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Județe', 'Domenii'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#judete', '#domenii'])
  })

  it('draws a band’s icon in place of its number, and no band is current before the browser says', () => {
    render(
      <HomeSectionNav
        title="Pagina"
        sections={[
          { id: 'judete', label: 'Județe', icon: MapPin },
          { id: 'domenii', label: 'Domenii', icon: Shapes },
        ]}
      />,
    )
    const links = within(screen.getByRole('navigation', { name: 'Secțiunile paginii' })).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Județe', 'Domenii'])
    expect(links.every((link) => link.querySelector('svg[aria-hidden="true"]'))).toBe(true)
    expect(links.some((link) => link.hasAttribute('aria-current'))).toBe(false)
  })

  it('draws the pending bar inert, with no link and no landmark', () => {
    const { container } = render(<HomeSectionNavPending title="Pagina" sections={SECTIONS} />)
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(container.querySelector('[inert]')?.textContent).toContain('Județe')
    expect(container.querySelectorAll('a')).toHaveLength(0)
  })
})
