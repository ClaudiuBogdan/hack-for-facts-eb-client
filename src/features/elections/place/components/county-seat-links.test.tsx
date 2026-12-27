import { renderToString } from 'react-dom/server'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { StartBand } from '@/features/elections/front-door/components/front-door-lists'
import { PlaceSearchBand } from '@/features/elections/results/components/place-search-band'

vi.mock('@/features/landing/components/search/deferred-landing-search', () => ({ DeferredLandingSearch: () => <input aria-label="Localitatea ta" /> }))

async function serve(Band: () => React.ReactNode, search = '') {
  const root = createRootRoute()
  const paths = ['/alegeri', '/alegeri/loc/$siruta', '/alegeri/analize']
  const router = createRouter({
    routeTree: root.addChildren(paths.map((path) => createRoute({ getParentRoute: () => root, path, component: Band }))),
    history: createMemoryHistory({ initialEntries: [`/alegeri${search}`] }),
  })
  await router.load()
  const view = document.createElement('div')
  view.innerHTML = renderToString(<RouterProvider router={router as never} />)
  return { view, places: [...view.querySelectorAll('a')].filter((link) => link.getAttribute('href')?.startsWith('/alegeri/loc/')) }
}
const seat = (places: readonly Element[], name: string) => places.find((link) => link.textContent === name)?.getAttribute('href')

/** The way from the elections hub and from a local election to a locality's page, in the server's HTML. */
describe.each([
  ['the front door', StartBand],
  ['a general local election', () => <PlaceSearchBand withSeats />],
])('%s', (_page, Band) => {
  it('links each county seat to its page', async () => {
    const { view, places } = await serve(Band)
    expect(places).toHaveLength(41)
    expect(seat(places, 'Cluj-Napoca')).toBe('/alegeri/loc/54975')
    expect(view.textContent).toContain('Reședințele de județ')
  })

  it('keeps an English reader in English, and nothing else of the address', async () => {
    const { places } = await serve(Band, '?data=2024-06-09&judet=CJ&lang=en')
    expect(seat(places, 'Cluj-Napoca')).toBe('/alegeri/loc/54975?lang=en')
  })
})
