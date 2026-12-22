import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// The build's chain: an entry graph of one chunk, and one catalogue per language and name.
vi.mock('virtual:script-chain', () => ({
  default: {
    entryGraph: ['/assets/react-b.js'],
    lazyRoutes: {
      '/bills/$id': ['/layout.js', '/shared.js'],
      '/bills/$id/': ['/bill.js', '/shared.js'],
      '/bills/$id/votes': ['/votes.js'],
    },
    catalogues: {
      'ro/core': ['/assets/catalog-core-ro.js'],
      'ro/companies': ['/assets/catalog-companies-ro.js'],
      'ro/messages': ['/assets/messages-ro.js'],
      'en/messages': ['/assets/messages-en.js'],
      'en/pnrr': ['/assets/pnrr-en.js'],
      'ro/pnrr': ['/assets/pnrr-ro.js'],
    },
  },
}))

const { ScriptChainPreloads } = await import('./script-chain-preloads')

/** The server render of `path` with the preloads under one page, as the root document places them. */
async function render(path: string, isServer = true) {
  const root = createRootRoute({ component: () => <ScriptChainPreloads /> })
  const page = createRoute({ getParentRoute: () => root, path: '$', component: () => null })
  const bill = createRoute({ getParentRoute: () => root, path: 'bills/$id' })
  const index = createRoute({ getParentRoute: () => bill, path: '/' })
  const router = createRouter({ routeTree: root.addChildren([page, bill.addChildren([index])]), history: createMemoryHistory({ initialEntries: [path] }), isServer })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

describe('ScriptChainPreloads', () => {
  it('adds just the matched lazy routes, parent first and shared chunks once', async () => {
    const html = await render('/bills/42')
    expect(html).toContain('"/assets/messages-ro.js","/layout.js","/shared.js","/bill.js"]')
    expect(html).not.toContain('votes.js')
  })

  it('writes the entry graph and the Romanian catalogue for a page in the default language', async () => {
    const html = await render('/cookie-policy')
    expect(html).toContain('"/assets/react-b.js","/assets/messages-ro.js"]')
    expect(html).not.toContain('messages-en')
  })

  it('writes only core and companies for a Romanian profile, and the full catalogue for later', async () => {
    const html = await render('/companies/1590082')
    expect(html).toContain('"/assets/react-b.js","/assets/catalog-core-ro.js","/assets/catalog-companies-ro.js"]')
    expect(html).toContain('["/assets/messages-ro.js"]')
  })

  it('leaves nothing for later on a page that loads the full catalogue itself', async () => {
    for (const path of ['/cookie-policy', '/pnrr']) expect(await render(path)).not.toContain('fetch(')
  })

  it("follows the address's language and the path's catalogue set, as the browser will", async () => {
    const html = await render('/pnrr?lang=en')
    expect(html).toContain('"/assets/react-b.js","/assets/messages-en.js","/assets/pnrr-en.js"]')
    expect(html).not.toContain('-ro.js')
  })

  it('removes its script once it has run, so hydration finds nothing in its place', async () => {
    expect(await render('/')).toMatch(/<script>for\(const h of .*;document\.currentScript\.remove\(\)<\/script>/u)
  })

  it('renders nothing in the browser', async () => {
    expect(await render('/', false)).not.toContain('<script')
  })
})
