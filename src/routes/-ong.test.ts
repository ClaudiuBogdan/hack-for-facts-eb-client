import { beforeEach, describe, expect, it, vi } from 'vitest'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const redirectMock = vi.fn((options: Record<string, unknown>) => ({ kind: 'redirect', options }))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  redirect: redirectMock,
}))

type Guarded = {
  readonly beforeLoad: (input: {
    readonly search?: Record<string, unknown>
    readonly params?: Record<string, string>
    readonly location?: { readonly href: string; readonly searchStr?: string }
  }) => void
}

const front = async () => (await import('./ong')).Route as unknown as Guarded
const below = async () => (await import('./ong_.$')).Route as unknown as Guarded

describe('/ong, the NGOs under their Romanian name (owner, 3 December 2026)', () => {
  beforeEach(() => {
    vi.resetModules()
    redirectMock.mockClear()
  })

  it('sends /ong to the NGOs’ front door for good in one hop (no trailing slash), keeping the query', async () => {
    const route = await front()
    expect(() => route.beforeLoad({ location: { href: '/ong?lang=en', searchStr: '?lang=en' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ href: '/ngos?lang=en', replace: true, statusCode: 301 })

    redirectMock.mockClear()
    expect(() => route.beforeLoad({ location: { href: '/ong', searchStr: '' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ href: '/ngos', replace: true, statusCode: 301 })
  })

  it('sends a path under /ong to the same path under /ngos, keeping the query', async () => {
    const route = await below()
    expect(() => route.beforeLoad({ location: { href: '/ong/4267117?lang=en', searchStr: '?lang=en' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ href: '/ngos/4267117?lang=en', replace: true, statusCode: 301 })

    redirectMock.mockClear()
    expect(() => route.beforeLoad({ location: { href: '/ong/registry/123', searchStr: '' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ href: '/ngos/registry/123', replace: true, statusCode: 301 })
  })

  it('sends /ong and /ong/, which the catch-all also answers (an empty rest), to /ngos in one hop', async () => {
    const route = await below()
    expect(() => route.beforeLoad({ location: { href: '/ong/?x=1', searchStr: '?x=1' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ href: '/ngos?x=1', replace: true, statusCode: 301 })

    redirectMock.mockClear()
    expect(() => route.beforeLoad({ location: { href: '/ong', searchStr: '' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ href: '/ngos', replace: true, statusCode: 301 })
  })
})
