import { describe, expect, it, vi } from 'vitest'
import { indexedLinks } from '@/test/route-head'
import { buildCampaignRouteHead, buildCampaignSeoMetadata } from './campaign-seo'

vi.mock('../hooks/use-campaign-content', () => ({
  getCampaignDefinition: () => ({
    id: 'buget',
    slug: 'buget',
    title: { ro: 'Cu ochii pe bugetele locale', en: 'Eyes on Local Budgets' },
    description: {
      ro: 'Descriere campanie',
      en: 'Campaign description',
    },
    forumUrl: 'https://forum.transparenta.eu/c/cu-ochii-pe-bugetele-locale/7',
    isActive: true,
    startDate: '2026-02-15',
    endDate: '2026-05-15',
  }),
  getCampaignText: (value: { ro: string; en?: string }, locale: 'ro' | 'en') =>
    locale === 'en' ? (value.en ?? value.ro) : value.ro,
}))

describe('campaign-seo', () => {
  it('builds indexable landing metadata with canonical and alternates', () => {
    const metadata = buildCampaignSeoMetadata({
      pageKind: 'landing',
      locale: 'ro',
    })

    expect(metadata.robots).toBe('index,follow')
    expect(metadata.canonicalUrl).toContain('/provocare')
    expect(metadata.canonicalUrl).not.toContain('?lang=en')
    expect(metadata.alternateUrls.en).toContain('?lang=en')
    expect(metadata.image.url).toContain('/assets/images/campaigns/buget/share/funky-campaign.png')
  })

  it('reuses the same campaign share image across campaign routes', () => {
    const hubMetadata = buildCampaignSeoMetadata({
      pageKind: 'hub',
      locale: 'ro',
      entityCui: '4305857',
    })

    const challengeMetadata = buildCampaignSeoMetadata({
      pageKind: 'challenges',
      locale: 'ro',
      entityCui: '4305857',
    })

    expect(hubMetadata.image.url).toContain('/assets/images/campaigns/buget/share/funky-campaign.png')
    expect(challengeMetadata.image.url).toBe(hubMetadata.image.url)
  })

  it('builds provocari canonical with lang query and noindex', () => {
    const metadata = buildCampaignSeoMetadata({
      pageKind: 'hub',
      locale: 'en',
      entityCui: '12345678',
    })

    expect(metadata.canonicalUrl).toContain('/primarie/12345678/buget?lang=en')
    expect(metadata.robots).toBe('noindex,follow')
  })

  it('marks principal map selector route as noindex', () => {
    const metadata = buildCampaignSeoMetadata({
      pageKind: 'principal-map',
      locale: 'ro',
    })

    expect(metadata.robots).toBe('noindex,follow')
    expect(metadata.canonicalUrl).toContain('/primarie/harta')
  })

  it('marks principal selector route as noindex', () => {
    const metadata = buildCampaignSeoMetadata({
      pageKind: 'principal-selector',
      locale: 'ro',
    })

    expect(metadata.robots).toBe('noindex,follow')
    expect(metadata.canonicalUrl).toContain('/primarie')
  })

  it('keeps the calendar of a city hall out of search, under its own address', () => {
    const metadata = buildCampaignSeoMetadata({
      pageKind: 'calendar',
      locale: 'ro',
      entityCui: '4305857',
    })

    expect(metadata.robots).toBe('noindex,follow')
    expect(metadata.canonicalUrl).toContain('/primarie/4305857/buget/calendar')
    expect(metadata.canonicalUrl).not.toContain('?lang=en')
  })

  it('describes the campaign with what the page shows, on the page in search only', () => {
    const nodes = (pageKind: 'landing' | 'hub' | 'principal-map') => buildCampaignRouteHead({ pageKind, locale: 'ro', entityCui: '12345678', siteUrl: 'https://transparenta.eu' }).scripts.map(({ children }) => JSON.parse(children) as Record<string, unknown>)
    expect(nodes('landing').map((node) => node['@type'])).toEqual(['WebPage', 'CreativeWork'])
    // schema.org has no type Campaign, a CreativeWork no start and end, and the page shows no such dates.
    for (const node of nodes('landing')) for (const key of ['additionalType', 'startDate', 'endDate', 'about']) expect(node).not.toHaveProperty(key)
    expect([...nodes('hub'), ...nodes('principal-map')]).toEqual([])
  })

  it('names an address and its pair on the page in search only', () => {
    const addressesOf = (head: ReturnType<typeof buildCampaignRouteHead>) => [...head.links, ...head.meta.filter((tag) => ('name' in tag && tag.name === 'canonical') || ('property' in tag && tag.property === 'og:url'))]
    const siteUrl = 'https://transparenta.eu'

    expect(addressesOf(buildCampaignRouteHead({ pageKind: 'landing', locale: 'ro', siteUrl }))).toEqual([
      ...indexedLinks(`${siteUrl}/provocare`),
      { property: 'og:url', content: `${siteUrl}/provocare` },
    ])
    for (const pageKind of ['hub', 'primarie', 'resources', 'principal-selector', 'principal-map', 'challenges', 'calendar'] as const) {
      expect(addressesOf(buildCampaignRouteHead({ pageKind, locale: 'ro', entityCui: '12345678', siteUrl })), pageKind).toEqual([])
    }
  })
})
