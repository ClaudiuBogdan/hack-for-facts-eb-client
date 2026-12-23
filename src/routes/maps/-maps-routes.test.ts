import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { globalSearchSchema } from '@/lib/global-search-schema'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { Route as EditorIndex } from './editor/index'
import { Route as EditorNew } from './editor/new'
import { Route as EditorMap } from './editor/$mapId'
import { Route as DatasetsIndex } from './datasets/index'
import { Route as DatasetsNew } from './datasets/new'
import { Route as DatasetsSeries } from './datasets/$datasetId'

type Meta = Readonly<Record<string, string>>
type RouteOptions = {
  readonly head: (input: { readonly match: { readonly context: { readonly locale: string } } }) => { readonly meta: readonly Meta[] }
  readonly validateSearch: (raw: Record<string, unknown>) => Record<string, unknown>
  readonly ssr?: boolean
  readonly pendingMinMs?: number
}

const optionsOf = (route: unknown) => (route as { readonly options: RouteOptions }).options

const MAPS_ROUTES = [
  ['/maps/editor/', EditorIndex],
  ['/maps/editor/new', EditorNew],
  ['/maps/editor/$mapId', EditorMap],
  ['/maps/datasets/', DatasetsIndex],
  ['/maps/datasets/new', DatasetsNew],
  ['/maps/datasets/$datasetId', DatasetsSeries],
] as const

const routeAt = (path: string) => MAPS_ROUTES.find(([routePath]) => routePath === path)![1]

describe('the maps routes', () => {
  it.each([
    ['/maps/editor/', 'Maps – Transparenta.eu'],
    ['/maps/datasets/', 'Data series – Transparenta.eu'],
    ['/maps/datasets/new', 'New data series – Transparenta.eu'],
    ['/maps/datasets/$datasetId', 'Data series – Transparenta.eu'],
    ['/maps/editor/$mapId', 'Map – Transparenta.eu'],
    ['/maps/editor/new', 'New map – Transparenta.eu'],
  ])('%s has its own title', (path, title) => {
    const head = optionsOf(routeAt(path)).head({ match: { context: { locale: 'en' } } })
    expect(head.meta).toContainEqual({ title })
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
  })

  const GARBAGE = { n: 'abc', sort: 'evil', scope: 1, filled: 7, details: 'yes', draftId: 123, from: '<x>', q: ['a'], lang: 'en' }

  it.each(MAPS_ROUTES)('%s: validateSearch survives garbage and keeps lang', (_path, route) => {
    const out = optionsOf(route).validateSearch(GARBAGE)
    expect(out.lang).toBe('en')
    // Present and undefined: a key left out would come back from the parent route's search.
    for (const key of ['n', 'sort', 'scope', 'filled', 'details', 'q', 'draftId']) expect(out).toHaveProperty(key, undefined)
    expect(out.from).toBe('<x>')
  })

  it('keeps the new map’s clone reference and state, and the series page’s values view', () => {
    const state = { series: [] }
    expect(optionsOf(EditorNew).validateSearch({ cloneRef: 'c1', state })).toEqual({ cloneRef: 'c1', state })
    expect(optionsOf(DatasetsNew).validateSearch({ draftId: 'd1', cloneRef: 'c1', valuesView: 'map', mapZoom: 7 })).toEqual({
      draftId: 'd1',
      cloneRef: 'c1',
      valuesView: 'map',
      mapZoom: 7,
    })
  })

  it('skips the minimum pending timer only for the new series page', () => {
    for (const [path, route] of MAPS_ROUTES) {
      expect(optionsOf(route).pendingMinMs, path).toBe(route === DatasetsNew ? 0 : undefined)
    }
  })

  it('keeps how each route renders', () => {
    expect(optionsOf(EditorIndex).ssr).toBeUndefined()
    for (const route of [EditorNew, EditorMap, DatasetsIndex, DatasetsNew, DatasetsSeries]) expect(optionsOf(route).ssr).toBe(false)
  })

  it.each([
    ['/maps/datasets', DatasetsIndex],
    ['/maps/datasets/new', DatasetsNew],
    ['/maps/editor', EditorIndex],
  ] as const)('%s: through the router, the page and the rebuilt address lose the garbage and keep lang', (path, route) => {
    // The app's root (passthrough) and codec: a child's search is merged over the parent's, so a key the child left
    // out would come back with its raw value.
    const root = createRootRoute({ validateSearch: globalSearchSchema })
    const page = createRoute({ getParentRoute: () => root, path, validateSearch: optionsOf(route).validateSearch })
    const router = createRouter({
      routeTree: root.addChildren([page]),
      history: createMemoryHistory({
        initialEntries: [`${path}?n=abc&sort=evil&scope=1&filled=7&details=yes&draftId=123&from=%3Cx%3E&q=%5B%22a%22%5D&lang=en`],
      }),
      parseSearch: parseAppSearch,
      stringifySearch: stringifyAppSearch,
    })
    const matches = router.matchRoutes(router.latestLocation)
    const search = matches[matches.length - 1].search as Record<string, unknown>
    expect(search).toEqual({ from: '<x>', lang: 'en' })
    for (const key of ['n', 'sort', 'scope', 'filled', 'details', 'draftId', 'q']) expect(search[key], key).toBeUndefined()
    const href = router.buildLocation({
      to: router.latestLocation.pathname,
      search: true,
      params: true,
      hash: true,
      state: true,
      _includeValidateSearch: true,
    } as Parameters<typeof router.buildLocation>[0]).href
    expect(href).toBe(`${path}?from=%3Cx%3E&lang=en`)
  })
})
