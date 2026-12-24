import { describe, expect, it, vi } from 'vitest'
import { indexedLinks } from '@/test/route-head'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
}))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: async () => 'https://transparenta.eu' }))

type Head = { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[] }
type Options = {
  readonly loader: () => Promise<{ readonly siteUrl?: string }>
  readonly head: (args: { readonly loaderData?: { readonly siteUrl?: string }; readonly match: { readonly context: { readonly locale: 'ro' | 'en' } } }) => Head
}

async function options(load: () => Promise<{ readonly Route: unknown }>): Promise<Options> {
  return ((await load()).Route as { options: Options }).options
}

/** Single pages in the section sitemap that named no canonical, or named it in a meta tag (GSC-001 T2). */
describe('the policy and terms pages name their own address', () => {
  for (const [path, load] of [
    ['/privacy', () => import('./privacy')],
    ['/cookie-policy', () => import('./cookie-policy')],
  ] as const) {
    it(`${path}: its own address, in the request’s language, from the origin its loader read`, async () => {
      const { loader, head } = await options(load)
      const loaderData = await loader()
      expect(head({ loaderData, match: { context: { locale: 'ro' } } }).links).toEqual(indexedLinks(`https://transparenta.eu${path}`))
      expect(head({ loaderData, match: { context: { locale: 'en' } } }).links).toEqual(indexedLinks(`https://transparenta.eu${path}`, 'en'))
      // No origin read: no canonical rather than one the browser would name differently.
      expect(head({ loaderData: undefined, match: { context: { locale: 'ro' } } }).links).toBeUndefined()
    })
  }

  it('/provocare/termeni-si-conditii: a canonical link, not a meta tag, and one address in either language (the terms are Romanian)', async () => {
    const { loader, head } = await options(() => import('./provocare_.termeni-si-conditii'))
    const loaderData = await loader()
    for (const locale of ['ro', 'en'] as const) {
      const page = head({ loaderData, match: { context: { locale } } })
      expect(page.links).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/provocare/termeni-si-conditii' }])
      expect(page.meta?.some((tag) => tag.name === 'canonical')).toBe(false)
      expect(page.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    }
    expect(head({ loaderData: undefined, match: { context: { locale: 'ro' } } }).links).toEqual([])
  })
})
