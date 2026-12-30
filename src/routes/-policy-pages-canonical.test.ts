import { describe, expect, it, vi } from 'vitest'
import { indexedLinks } from '@/test/route-head'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
}))

type Head = { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[] }
type Options = { readonly head: (args: { readonly match: { readonly context: { readonly locale: 'ro' | 'en'; readonly siteUrl: string } } }) => Head }
const siteUrl = 'https://transparenta.eu'

async function options(load: () => Promise<{ readonly Route: unknown }>): Promise<Options> {
  return ((await load()).Route as { options: Options }).options
}

/** Single pages in the section sitemap that named no canonical, or named it in a meta tag (GSC-001 T2). */
describe('the policy and terms pages name their own address', () => {
  for (const [path, load] of [
    ['/privacy', () => import('./privacy')],
    ['/cookie-policy', () => import('./cookie-policy')],
  ] as const) {
    it(`${path}: its own address, in the request’s language`, async () => {
      const { head } = await options(load)
      expect(head({ match: { context: { locale: 'ro', siteUrl } } }).links).toEqual(indexedLinks(`${siteUrl}${path}`))
      expect(head({ match: { context: { locale: 'en', siteUrl } } }).links).toEqual(indexedLinks(`${siteUrl}${path}`, 'en'))
    })
  }

  it('/provocare/termeni-si-conditii: a canonical link, not a meta tag, and one address in either language (the terms are Romanian)', async () => {
    const { head } = await options(() => import('./provocare_.termeni-si-conditii'))
    for (const locale of ['ro', 'en'] as const) {
      const page = head({ match: { context: { locale, siteUrl } } })
      expect(page.links).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/provocare/termeni-si-conditii' }])
      expect(page.meta?.some((tag) => tag.name === 'canonical')).toBe(false)
      expect(page.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
      // A shared link reads `property`, and shows the page's own title in the page's language.
      const title = page.meta?.find((tag) => 'title' in tag)?.title
      for (const tag of [{ property: 'og:title', content: title }, { name: 'twitter:title', content: title }, { property: 'og:locale', content: 'ro_RO' }]) expect(page.meta).toContainEqual(tag)
    }
  })
})
