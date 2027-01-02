import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { expect, it } from 'vitest'
import { cachedSeedVersionsOf } from './use-disclosure-watch'

/** On the router itself, not a stand-in: where it keeps the pages left is its own affair, and changed between two versions. */
it('reads the publication of a page left and of a page preloaded, and drops neither', async () => {
  const root = createRootRoute()
  const page = (path: string, disclosure: string) => createRoute({ getParentRoute: () => root, path, loader: () => ({ disclosure }) })
  const router = createRouter({
    routeTree: root.addChildren([page('/left', 'p1'), page('/open', 'p2'), page('/hovered', 'p3')]),
    history: createMemoryHistory({ initialEntries: ['/left'] }),
  })
  await router.load()
  expect(cachedSeedVersionsOf(router)).toEqual([])

  await router.navigate({ to: '/open' as never })
  await router.preloadRoute({ to: '/hovered' as never })
  expect([...cachedSeedVersionsOf(router)].sort()).toEqual(['p1', 'p3'])
  // Only looked at: both are still there, until the cache is cleared.
  expect(cachedSeedVersionsOf(router)).toHaveLength(2)
  router.clearCache()
  expect(cachedSeedVersionsOf(router)).toEqual([])
})
