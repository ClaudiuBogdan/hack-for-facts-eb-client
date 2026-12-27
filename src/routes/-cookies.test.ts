import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
}))

type Head = { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[] }
const { Route } = await import('./cookies')
const { head } = (Route as unknown as { options: { head: (args: { match: { context: { locale: string; siteUrl: string } } }) => Head } }).options

describe('the cookie settings page route', () => {
  it('keeps the settings page out of search results, while its links are still followed', () => {
    const page = head({ match: { context: { locale: 'ro', siteUrl: 'https://transparenta.eu' } } })
    expect(page.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    expect(page.links).toContainEqual({ rel: 'canonical', href: 'https://transparenta.eu/cookies' })
  })

  it('reads an old inbound way back, but never one that points at the settings page itself', () => {
    const { validateSearch } = (Route as unknown as { options: { validateSearch: { parse: (value: unknown) => { redirect?: string } } } }).options
    expect(validateSearch.parse({ redirect: '/achizitii?an=2025' }).redirect).toBe('/achizitii?an=2025')
    expect(validateSearch.parse({ redirect: '/cookies?redirect=%2Fachizitii' }).redirect).toBeUndefined()
  })

  it('says noindex in English too', () => {
    expect(head({ match: { context: { locale: 'en', siteUrl: 'https://transparenta.eu' } } }).meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
  })
})
