import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: Record<string, unknown>) => ({ options }) }))

const { Route } = await import('./mos-craciun')
type Meta = { readonly title?: string; readonly name?: string; readonly property?: string; readonly content?: string }
const options = (Route as unknown as { options: { head: (input: unknown) => { meta: readonly Meta[]; links?: readonly { rel: string }[] }; headers: () => Record<string, string> } }).options

describe('the Moș Crăciun route', () => {
  it('stays out of search engines and names itself invented wherever it is shared', () => {
    const { meta, links } = options.head({ match: { context: { locale: 'ro' } } })
    expect(meta.find(({ name }) => name === 'robots')?.content).toBe('noindex,follow')
    expect(links?.some(({ rel }) => rel === 'canonical') ?? false).toBe(false)
    expect(meta.find(({ title }) => title)?.title).toContain('inventată')
    expect(meta.find(({ property }) => property === 'og:title')?.content).toContain('inventată')
    expect(meta.find(({ property }) => property === 'og:image')?.content).toMatch(/\/assets\/images\/campaigns\/mos-craciun\.jpg$/)
  })

  it('does not put itself forward for the shared cache, whose paths are listed one by one', () => {
    expect(options.headers()).toEqual({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
  })
})
