import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { expect, it, vi } from 'vitest'
import { prepareChartLink } from './prepare-chart-link'
import { parseAppSearch, stringifyAppSearch } from './router-search-codec'

it('prepares the synchronous router before its first read of a compressed link', async () => {
  const chart = { id: 'demo', title: 'Cheltuieli' }
  const token = 'v1.' + deflateRawSync(JSON.stringify(chart)).toString('base64url')
  const url = new URL(`https://example.test/charts/demo?z=${token}`)
  await prepareChartLink(url)
  expect(parseAppSearch(url.search)).toEqual({ chart })
  const packed = new URLSearchParams(stringifyAppSearch({ chart })).get('z')!
  expect(JSON.parse(inflateRawSync(Buffer.from(packed.slice(3), 'base64url')).toString())).toEqual(chart)
})

it('decodes the target of a short link before the first router parse', async () => {
  vi.resetModules()
  const { navigateShareRedirect } = await import('./share-redirect')
  const { parseAppSearch } = await import('./router-search-codec')
  const chart = { id: 'short' }
  const token = 'v1.' + deflateRawSync(JSON.stringify(chart)).toString('base64url')
  const navigate = vi.fn()
  await navigateShareRedirect({
    currentOrigin: 'https://example.test',
    redirectUrl: `/charts/short?z=${token}`,
    router: {
      parseLocation: (location) => {
        const { href, search } = location as { href: string; search: string }
        expect(parseAppSearch(search)).toEqual({ chart })
        return { href }
      },
    },
    navigate,
    replaceLocation: vi.fn(),
  })
  expect(navigate).toHaveBeenCalledOnce()
})

it('lets hydration continue if the codec cannot load', async () => {
  vi.resetModules()
  vi.doMock('./install-url-state-codec', () => {
    throw new Error('Failed to fetch dynamically imported module')
  })
  try {
    const { prepareChartLink } = await import('./prepare-chart-link')
    const { parseAppSearch } = await import('./router-search-codec')
    const url = new URL('https://example.test/charts/demo?z=v1.unread')
    await prepareChartLink(url)
    expect(parseAppSearch(url.search)).toEqual({ z: 'v1.unread' })
  } finally {
    vi.doUnmock('./install-url-state-codec')
  }
})
