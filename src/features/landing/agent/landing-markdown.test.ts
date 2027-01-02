import { describe, expect, it, vi } from 'vitest'

const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({ _: (message: string) => (locale === 'en' ? `[en] ${message}` : message) })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))
// The public-investments gate off, as on the live site: its section is not offered.
vi.mock('@/config/feature-flags', () => ({ isFeatureEnabled: () => false }))

const { renderLandingMarkdown } = await import('./landing-markdown')
const { visibleGroups } = await import('../lib/landing-groups')

const SITE = 'https://transparenta.eu'
const HEAD = { title: 'Transparenta.eu – Date publice, pe înțeles', description: 'Bugete, achiziții, legislație.', canonical: SITE }
const NOW = new Date('2026-12-02T08:00:00Z')
const render = (locale: 'ro' | 'en' = 'ro') => renderLandingMarkdown({ head: HEAD, locale, siteUrl: SITE, search: '', now: NOW })

describe('renderLandingMarkdown', () => {
  it("opens with the page's own front matter, title, hero line and description", () => {
    const markdown = render()
    expect(
      markdown.startsWith(
        [
          '---',
          'title: "Transparenta.eu – Date publice, pe înțeles"',
          'description: "Bugete, achiziții, legislație."',
          'url: "https://transparenta.eu/"',
          'canonical: "https://transparenta.eu"',
          'language: ro',
          'retrieved: 2026-12-02T08:00:00.000Z',
          '---',
          '',
          '# Transparenta.eu – Date publice, pe înțeles',
          '',
          'Din surse oficiale, pentru decizii informate.',
          '',
          'Bugete, achiziții, legislație.',
          '',
        ].join('\n'),
      ),
    ).toBe(true)
  })

  it("lists the four national figures as the page's band does, each with its source and its page", () => {
    const markdown = render()
    expect(markdown).toContain('## România în cifre')
    expect(markdown).toContain('- [Produs intern brut](https://ec.europa.eu/eurostat/web/products-euro-indicators/w/2-21102026-ap): 1.930 mld. lei · Eurostat · România, GDP mp, 2025 · prețuri curente, provizoriu')
    expect(markdown).toContain('- [Cheltuieli bugetare consolidate](https://transparenta.eu/national-budget/analytics?perioada=2025): 809 mld. lei · MFin · 2025 · date operative')
    expect(markdown).toContain('- [Deficit bugetar (cash)](https://transparenta.eu/national-budget/analytics?tip=sold&perioada=2025): 146 mld. lei · MFin · 2025 · date operative')
    expect(markdown).toContain('- [Populație rezidentă](https://transparenta.eu/ins/seturi/POP105A): 19,04 mil. · INS · 1 ian. 2026 · provizoriu')
  })

  it('lists the start-here institutions, as the panel describes them, and the way to all of them', () => {
    const markdown = render()
    expect(markdown).toContain('## Instituții')
    expect(markdown).toContain('- [Municipiul Sibiu](https://transparenta.eu/entities/4270740): Primărie · Jud. Sibiu')
    expect(markdown).toContain('- [Municipiul București](https://transparenta.eu/entities/4267117): Primărie · București')
    expect(markdown).toContain('- [Ministerul Sănătății](https://transparenta.eu/entities/4266456): Minister · București')
    expect(markdown).toContain('[Toate instituțiile](https://transparenta.eu/public-institutions)')
  })

  it('lists every section the page offers, grouped as on the page, and none behind a closed gate', () => {
    const markdown = render()
    expect(markdown).toContain('## Toate secțiunile\n\nLegături către fiecare secțiune a platformei.')
    expect(markdown).toContain('### Banii publici')
    expect(markdown).toContain('- [Buget național](https://transparenta.eu/national-budget): De unde vin banii statului și pe ce se duc, an de an.')
    expect(markdown).not.toContain('/investitii-publice')
    const offered = visibleGroups().flatMap((group) => group.entries)
    for (const entry of offered) expect(markdown).toContain(`(https://transparenta.eu${entry.to})`)
    expect(markdown).toContain('- [Studii](https://transparenta.eu/studii): ')
  })

  it("ends with the site's guides for agents", () => {
    expect(
      render()
        .trimEnd()
        .endsWith('[llms.txt](https://transparenta.eu/llms.txt) · [sitemap.xml](https://transparenta.eu/sitemap.xml) · [api-guide.md](https://transparenta.eu/api-guide.md)'),
    ).toBe(true)
  })

  it('answers in English with ?lang=en: translated text, English numbers, and every page link in English', () => {
    const markdown = renderLandingMarkdown({ head: HEAD, locale: 'en', siteUrl: SITE, search: '?lang=en', now: NOW })
    expect(markdown).toContain('url: "https://transparenta.eu/?lang=en"')
    expect(markdown).toContain('language: en')
    expect(markdown).toContain('## [en] România în cifre')
    expect(markdown).toContain('- [[en] Produs intern brut](https://ec.europa.eu/eurostat/web/products-euro-indicators/w/2-21102026-ap): 1,930 [en] mld. lei · [en] Eurostat · România, GDP mp, 2025 · prețuri curente, provizoriu')
    expect(markdown).toContain('(https://transparenta.eu/national-budget/analytics?tip=sold&perioada=2025&lang=en)')
    expect(markdown).toContain('- [[en] Studii](https://transparenta.eu/studii?lang=en)')
    expect(markdown).toContain('(https://transparenta.eu/national-budget/analytics?perioada=2025&lang=en)')
    expect(markdown).toContain('(https://transparenta.eu/national-budget?lang=en)')
    expect(markdown).toContain('(https://transparenta.eu/entities/4270740?lang=en)')
  })

  it("carries no person's name (no team band) and no long digit run", () => {
    const markdown = render()
    expect(markdown).not.toMatch(/Fondator|Oamenii din spatele/u)
    expect(markdown).not.toMatch(/\d{11,}/u)
  })
})
