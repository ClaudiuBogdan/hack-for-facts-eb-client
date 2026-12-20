import { ARTICLE } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/article'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { prototype } from './population.prototype'

// The test runner doesn't compile Lingui macros. Reuse the project's
// tagged-template mock for useLingui().t as well.
vi.mock('@lingui/react/macro', async () => {
  const { t } = await import('@lingui/core/macro')
  const { Trans } = await import('@/test/mocks/lingui-react-macro')
  return { Trans, useLingui: () => ({ t }) }
})

function renderReview() {
  const Gallery = prototype.variants.all.component
  const root = document.createElement('div')
  root.innerHTML = renderToStaticMarkup(<Gallery />)
  return root
}

describe('population study review', () => {
  it('renders each figure, its underlying table, title and sources without JavaScript', () => {
    const review = renderReview()
    const sections = review.querySelectorAll('section[id]')
    expect(sections).toHaveLength(14)
    expect(Array.from(sections, (s) => s.id)).toEqual(Object.keys(prototype.variants).filter((key) => key !== 'all'))
    for (const section of sections) {
      const figure = section.querySelector('figure')
      expect(figure?.getAttribute('aria-labelledby'), section.id).toBe(figure?.querySelector('h3')?.id)
      expect(figure?.querySelector('table caption')?.textContent, section.id).toBeTruthy()
      expect(figure?.querySelector('tbody tr'), section.id).toBeTruthy()
      expect(figure?.querySelector('a[href^="https:"], a[href^="/ins/seturi/"]'), section.id).toBeTruthy()
      expect(figure?.querySelector('[aria-hidden=true] :is(input, button, a)'), section.id).toBeNull()
    }
  })

  it('opens the INS explorer from the figures that cite TEMPO matrices', () => {
    const review = renderReview()
    for (const [section, code] of [
      ['d07', 'POP105A'],
      ['d09', 'POP107D'],
      ['d10', 'POP107D'],
      ['access', 'POP107D'],
      ['d12', 'FOM104D'],
      ['d12', 'LOC104B'],
      ['moves', 'POP311A'],
    ] as const) {
      expect(review.querySelector(`#${section} a[href^="/ins/seturi/${code}?"]`), section).toBeTruthy()
    }
  })

  it('keeps the annual comparison operable and supplies all 15 observations', () => {
    const plot = renderReview().querySelector('#moves')
    expect(plot?.querySelectorAll('tbody tr')).toHaveLength(15)
    const slider = plot?.querySelector('input[type="range"]')
    expect(slider?.getAttribute('min')).toBe('0')
    expect(slider?.getAttribute('max')).toBe('14')
    expect(slider?.getAttribute('value')).toBe('14')
    expect(slider?.getAttribute('aria-valuetext')).toContain('2025')
    expect(slider?.getAttribute('aria-label')).toBeTruthy()
  })
})

it('keeps the original pull quotes faithful to the metropolitan preview', () => {
  const prose = Object.values(import.meta.glob<string>('/src/development/prototypes/studies/metropolitan-preview.ro.mdx', { query: '?raw', import: 'default', eager: true })).join('\n')
  for (const quote of ARTICLE.pullQuotes) expect(prose, quote.text.ro).toContain(quote.text.ro)
})
