import { beforeEach, describe, expect, it, vi } from 'vitest'

const capture = vi.hoisted(() => vi.fn())
vi.mock('@/lib/analytics', () => ({
  Analytics: { capture, EVENTS: { ChartCreated: 'chart_created' } },
}))

type BeforeLoad = (context: { preload: boolean; search: Record<string, unknown> }) => unknown
type Redirected = { readonly options: { readonly to: string; readonly search: Record<string, unknown> } }

async function visit(search: Record<string, unknown>): Promise<Redirected> {
  const { Route } = await import('./new')
  const beforeLoad = Route.options.beforeLoad as BeforeLoad
  try {
    beforeLoad({ preload: false, search })
  } catch (thrown) {
    return thrown as Redirected
  }
  throw new Error('no redirect')
}

describe('/charts/new', () => {
  beforeEach(() => capture.mockClear())

  it('creates nothing, and tells analytics nothing, when a hover only preloads it', async () => {
    const { Route } = await import('./new')
    const beforeLoad = Route.options.beforeLoad as BeforeLoad
    expect(beforeLoad({ preload: true, search: {} })).toBeUndefined()
    expect(capture).not.toHaveBeenCalled()
  })

  it('creates a chart and opens it on a real visit', async () => {
    const redirected = await visit({})
    expect(capture).toHaveBeenCalledTimes(1)
    expect(redirected).toMatchObject({ options: { to: '/charts/$chartId' } })
    expect(redirected.options.search).not.toHaveProperty('lang')
  })

  it('opens the new chart in English when the address says lang=en, and only then', async () => {
    expect((await visit({ lang: 'en' })).options.search).toMatchObject({ view: 'config', lang: 'en' })
    for (const lang of ['ro', 'EN', ['en', 'en'], true]) {
      expect((await visit({ lang })).options.search).not.toHaveProperty('lang')
    }
  })
})
