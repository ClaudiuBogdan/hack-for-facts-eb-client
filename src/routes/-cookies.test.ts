import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
}))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: async () => 'https://transparenta.eu' }))

type Head = { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[] }
const { Route } = await import('./cookies')
const { head } = (Route as unknown as { options: { head: (args: { loaderData?: { siteUrl?: string }; match: { context: { locale: string } } }) => Head } }).options

describe('the cookie settings page route', () => {
  it('keeps the settings page out of search results, while its links are still followed', () => {
    const page = head({ loaderData: { siteUrl: 'https://transparenta.eu' }, match: { context: { locale: 'ro' } } })
    expect(page.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    expect(page.links).toContainEqual({ rel: 'canonical', href: 'https://transparenta.eu/cookies' })
  })

  it('reads an old inbound way back, but never one that points at the settings page itself', () => {
    const { validateSearch } = (Route as unknown as { options: { validateSearch: { parse: (value: unknown) => { redirect?: string } } } }).options
    expect(validateSearch.parse({ redirect: '/achizitii?an=2025' }).redirect).toBe('/achizitii?an=2025')
    expect(validateSearch.parse({ redirect: '/cookies?redirect=%2Fachizitii' }).redirect).toBeUndefined()
  })

  it('says noindex in English too, and when the origin could not be read', () => {
    expect(head({ loaderData: { siteUrl: 'https://transparenta.eu' }, match: { context: { locale: 'en' } } }).meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    expect(head({ loaderData: undefined, match: { context: { locale: 'ro' } } }).meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
  })
})
