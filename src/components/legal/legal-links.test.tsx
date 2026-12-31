import { renderToString } from 'react-dom/server'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { CookiePolicyContentEn } from './CookiePolicyContentEn'
import { CookiePolicyContentRo } from './CookiePolicyContentRo'
import { TermsContentEn } from './TermsContentEn'
import { TermsContentRo } from './TermsContentRo'

/** The addresses of the site a legal text links, as the server sends them. */
async function linksOf(Content: () => React.ReactNode, address: string): Promise<readonly string[]> {
  const root = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const page = createRoute({ getParentRoute: () => root, path: '$', component: () => <Content /> })
  const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: [address] }) })
  await router.load()
  return [...renderToString(<RouterProvider router={router as never} />).matchAll(/href="(\/[^"]*)"/gu)].map(([, href]) => href!)
}

describe('the links between the legal pages', () => {
  it.each([
    ['terms', TermsContentEn, TermsContentRo],
    ['the cookie policy', CookiePolicyContentEn, CookiePolicyContentRo],
  ])('%s: the English text leads to English pages, the Romanian one to bare addresses', async (_name, English, Romanian) => {
    const english = await linksOf(English, '/text?lang=en')
    expect(english.length).toBeGreaterThan(1)
    expect(english.filter((href) => !/^\/[a-z-]+\?lang=en$/u.test(href))).toEqual([])
    expect((await linksOf(Romanian, '/text')).filter((href) => href.includes('lang'))).toEqual([])
  })
})
