import { describe, expect, it, vi } from 'vitest'
import { indexedLinks } from '@/test/route-head'

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
}))

type HeadInput = { readonly match: { readonly context: { readonly locale: 'ro' | 'en'; readonly siteUrl?: string }; readonly search: Record<string, unknown> } }
type Head = { readonly meta: ReadonlyArray<Record<string, unknown>>; readonly links?: ReadonlyArray<Record<string, unknown>> }
type Options = { readonly head: (input: HeadInput) => Head }

async function route(): Promise<Options> {
  const { Route } = await import('./index')
  return Route as unknown as Options
}

const headInput = (locale: 'ro' | 'en' = 'ro', search: Record<string, unknown> = {}): HeadInput => ({
  match: { context: { locale, siteUrl: 'https://transparenta.eu' }, search },
})

describe('/ins/comparatii head', () => {
  it('names the page for the tab and for a shared link’s card, never with the site’s English defaults', async () => {
    const { meta } = (await route()).head(headInput())
    const title = 'Compară teritorii · Statistici INS — Transparenta.eu'
    expect(meta).toContainEqual({ title })
    expect(meta).toContainEqual({ property: 'og:title', content: title })
    expect(meta).toContainEqual({ name: 'twitter:title', content: title })
    expect(String(meta.find((tag) => tag.property === 'og:description')?.content)).toContain('șase locuri')
  })

  it('names its own address as the canonical, in the request’s language (GSC-001 T2)', async () => {
    const { head } = await route()
    expect(head(headInput()).links).toEqual(indexedLinks('https://transparenta.eu/ins/comparatii'))
    expect(head(headInput('en', { lang: 'en' })).links).toEqual(indexedLinks('https://transparenta.eu/ins/comparatii', 'en'))
  })

  it('keeps a chosen comparison out of the index, naming no canonical', async () => {
    const { head } = await route()
    for (const search of [{ cod: 'SOM101F' }, { teritorii: 'CJ' }, { perioada: '2024' }, { vedere: 'schimbare' }]) {
      const page = head(headInput('ro', search))
      expect(page.meta, JSON.stringify(search)).toContainEqual({ name: 'robots', content: 'noindex,follow' })
      expect(page.links, JSON.stringify(search)).toEqual([])
    }
  })
})
