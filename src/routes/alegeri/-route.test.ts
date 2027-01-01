import { createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { Route } from './route'

describe('/alegeri layout', () => {
  it('lets the elections pages through the area’s gate while the area is on', () => {
    const beforeLoad = (Route as unknown as { readonly options: { readonly beforeLoad: () => void } }).options.beforeLoad
    expect(beforeLoad).not.toThrow()
  })
})

describe('the language of a link between the elections pages', () => {
  const root = createRootRoute()
  const layout = Route.update({ id: '/alegeri', path: '/alegeri', getParentRoute: () => root } as never)
  const page = createRoute({ getParentRoute: () => layout, path: '$electionKey' })
  const elsewhere = createRoute({ getParentRoute: () => root, path: '/harta' })
  const routeTree = root.addChildren([layout.addChildren([page]), elsewhere])
  /** The search of the address a link on `address` leads to, as the site's own router writes it. */
  const linkFrom = (address: string, search?: unknown, to = '/alegeri/$electionKey') => {
    const router = createRouter({ routeTree, parseSearch: parseAppSearch, stringifySearch: stringifyAppSearch, history: createMemoryHistory({ initialEntries: [address] }) } as never)
    const { href } = router.buildLocation({ to, params: { electionKey: 'ro:local:2024' }, search } as never)
    return Object.fromEntries(new URL(href, 'https://transparenta.eu').searchParams)
  }

  it('stays in the address, whatever the link says of its own search', () => {
    expect(linkFrom('/alegeri?lang=en')).toEqual({ lang: 'en' })
    expect(linkFrom('/alegeri?lang=en&zona=CJ', { data: '2024-06-09' })).toEqual({ data: '2024-06-09', lang: 'en' })
    expect(linkFrom('/harta?lang=en', undefined, '/alegeri')).toEqual({ lang: 'en' })
  })

  it('is never added on an address that names none, or more than one', () => {
    expect(linkFrom('/alegeri', { data: '2024-06-09' })).toEqual({ data: '2024-06-09' })
    expect(linkFrom('/alegeri?lang=en&lang=ro')).toEqual({})
  })

  it('is left to a link that names one, as the language switch does', () => {
    const switchTo = (lang: 'en' | undefined) => (previous: Record<string, unknown>) => ({ ...previous, lang })
    expect(linkFrom('/alegeri?lang=en&zona=CJ', switchTo(undefined))).toEqual({ zona: 'CJ' })
    expect(linkFrom('/alegeri?zona=CJ', switchTo('en'))).toEqual({ zona: 'CJ', lang: 'en' })
  })
})
