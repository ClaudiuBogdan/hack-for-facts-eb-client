import { describe, expect, it } from 'vitest'

/**
 * The map editor and the datasets are a reader's own tools, drawn in the browser: no address of them belongs in a
 * search index, as with the chart editor (GSC-001, audit A3). Their server HTML says so; they name no canonical.
 */
const ROUTES = [
  () => import('./editor/index'),
  () => import('./editor/$mapId'),
  () => import('./editor/new'),
  () => import('./datasets/index'),
  () => import('./datasets/$datasetId'),
  () => import('./datasets/new'),
]

type Head = { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[] }

describe('the map editor and datasets (GSC-001 A3)', () => {
  it('say noindex,follow in their server HTML and name no canonical', async () => {
    for (const load of ROUTES) {
      const { Route } = await load()
      const head = (Route.options as unknown as { head?: (input: { readonly match: { readonly context: { readonly locale: string } } }) => Head }).head
      expect(typeof head).toBe('function')
      const tags = head!({ match: { context: { locale: 'ro' } } })
      expect(tags.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
      expect(tags.links ?? []).not.toContainEqual(expect.objectContaining({ rel: 'canonical' }))
    }
  })
})
