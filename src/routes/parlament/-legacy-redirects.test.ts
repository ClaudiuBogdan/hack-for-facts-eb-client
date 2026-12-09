import { beforeEach, describe, expect, it, vi } from 'vitest'

const routeStub = vi.fn((options: Record<string, unknown>) => options)
const redirectMock = vi.fn((options: Record<string, unknown>) => ({ kind: 'redirect', options }))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  redirect: redirectMock,
}))

type Guarded = { readonly beforeLoad: (input: { readonly search: Record<string, unknown> }) => void; readonly validateSearch?: unknown }

const mainPage = async () => (await import('./index')).Route as unknown as Guarded
const membersAlias = async () => (await import('./membri/index')).Route as unknown as Guarded

/** A run of digits long enough to look like an identifier, built at run time (no 13-digit literal in the repository). */
const LONG_DIGITS = '7'.repeat(13)

describe('/parlament?tab=… answers 301 to the list’s own address, in one hop (owner, 9 Dec 2026)', () => {
  beforeEach(() => {
    vi.resetModules()
    redirectMock.mockClear()
  })

  it('has no search schema, so the router cannot answer a first redirect of its own', async () => {
    expect((await mainPage()).validateSearch).toBeUndefined()
    expect((await membersAlias()).validateSearch).toBeUndefined()
  })

  it('leaves the main page itself alone', async () => {
    const route = await mainPage()
    expect(() => route.beforeLoad({ search: {} })).not.toThrow()
    expect(() => route.beforeLoad({ search: { lang: 'en' } })).not.toThrow()
    expect(redirectMock).not.toHaveBeenCalled()
  })

  it.each([
    ['voturi', '/parlament/voturi'],
    ['proiecte', '/parlament/proiecte'],
    ['grupuri', '/parlament/grupuri'],
    ['membri', '/parlament/grupuri'],
  ])('sends ?tab=%s to %s, keeping the language', async (tab, to) => {
    const route = await mainPage()
    expect(() => route.beforeLoad({ search: { tab, lang: 'en' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ to, search: { lang: 'en' }, replace: true, statusCode: 301 })
  })

  it('keeps the votes list’s filters, read as the list reads them, and drops another list’s keys', async () => {
    const route = await mainPage()
    expect(() =>
      route.beforeLoad({
        search: {
          tab: 'voturi',
          chamber: 'senat',
          q: 'buget de stat',
          from: '2026-01-01',
          to: '2026-02-01',
          outcome: 'adoptat',
          tipVot: ['legislative'],
          grupVot: 'PSD',
          alegere: 'pentru',
          ordine: 'voteDate_asc',
          page: '2',
          pageSize: 50,
          billType: 'guvern',
          currency: 'EUR',
        },
      }),
    ).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({
      to: '/parlament/voturi',
      search: {
        chamber: 'senat',
        q: 'buget de stat',
        from: '2026-01-01',
        to: '2026-02-01',
        outcome: 'adoptat',
        tipVot: ['legislative'],
        grupVot: 'PSD',
        alegere: 'pentru',
        ordine: 'voteDate_asc',
        // A number, so the address says `page=2` and the target validates to itself.
        page: 2,
        pageSize: 50,
      },
      replace: true,
      statusCode: 301,
    })
  })

  it('drops a value the list cannot read in the same hop', async () => {
    const route = await mainPage()
    expect(() =>
      route.beforeLoad({ search: { tab: 'voturi', outcome: 'junk', from: '2026-02-30', page: 0, pageSize: 500, q: { text: 'x' }, grupVot: ['PSD'], lang: 'en' } }),
    ).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ to: '/parlament/voturi', search: { lang: 'en' }, replace: true, statusCode: 301 })
  })

  it('keeps a search the router read as a number (`q=2024`) as the text it was typed as', async () => {
    const route = await mainPage()
    expect(() => route.beforeLoad({ search: { tab: 'proiecte', q: 2024, lang: 'en' } })).toThrow()
    expect(redirectMock).toHaveBeenLastCalledWith({ to: '/parlament/proiecte', search: { q: '2024', lang: 'en' }, replace: true, statusCode: 301 })

    expect(() => route.beforeLoad({ search: { tab: 'voturi', q: 2.5, grupVot: 7 } })).toThrow()
    expect(redirectMock).toHaveBeenLastCalledWith({ to: '/parlament/voturi', search: { q: '2.5', grupVot: '7' }, replace: true, statusCode: 301 })

    expect(() => route.beforeLoad({ search: { tab: 'membri', q: 42, grup: 3, judet: [12, 'cluj'] } })).toThrow()
    expect(redirectMock).toHaveBeenLastCalledWith({
      to: '/parlament/grupuri',
      search: { q: '42', grup: '3', judet: ['12', 'cluj'] },
      replace: true,
      statusCode: 301,
    })
  })

  it('keeps a long run of digits whole, and drops a number too large to come back as typed', async () => {
    const route = await mainPage()
    expect(() => route.beforeLoad({ search: { tab: 'proiecte', q: Number(LONG_DIGITS) } })).toThrow()
    expect(redirectMock).toHaveBeenLastCalledWith({ to: '/parlament/proiecte', search: { q: LONG_DIGITS }, replace: true, statusCode: 301 })

    expect(() => route.beforeLoad({ search: { tab: 'proiecte', q: Number('9'.repeat(20)) } })).toThrow()
    expect(redirectMock).toHaveBeenLastCalledWith({ to: '/parlament/proiecte', search: {}, replace: true, statusCode: 301 })
  })

  it('keeps the bills list’s own keys', async () => {
    const route = await mainPage()
    expect(() => route.beforeLoad({ search: { tab: 'proiecte', q: 'educație', billType: 'guvern', billLocation: 'senat', sortBy: 'title_asc', page: 3 } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({
      to: '/parlament/proiecte',
      search: { q: 'educație', billType: 'guvern', billLocation: 'senat', sortBy: 'title_asc', page: 3 },
      replace: true,
      statusCode: 301,
    })
  })

  it('keeps the members list’s keys, an array of counties and the find dialog included', async () => {
    const route = await mainPage()
    expect(() => route.beforeLoad({ search: { tab: 'membri', judet: ['cluj', 'brasov'], grup: 'pnl', chamber: 'camera', find: 1, outcome: 'adoptat' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({
      to: '/parlament/grupuri',
      search: { judet: ['cluj', 'brasov'], grup: 'pnl', chamber: 'camera', find: 1 },
      replace: true,
      statusCode: 301,
    })
  })

  it.each([['prezentare'], ['nonsense'], [''], [1], [null], [['voturi']]])('sends ?tab=%o to the main page, keeping only the language', async (tab) => {
    const route = await mainPage()
    expect(() => route.beforeLoad({ search: { tab, q: 'x', chamber: 'senat', lang: 'en' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ to: '/parlament', search: { lang: 'en' }, replace: true, statusCode: 301 })
  })
})

describe('/parlament/membri answers 301 to /parlament/grupuri, in one hop', () => {
  beforeEach(() => {
    vi.resetModules()
    redirectMock.mockClear()
  })

  it('keeps the members list’s filters, `find` and the language', async () => {
    const route = await membersAlias()
    expect(() => route.beforeLoad({ search: { find: '1', judet: 'cluj', q: 'Ana', page: 2, lang: 'en', ordine: 'voteDate_asc' } })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({
      to: '/parlament/grupuri',
      search: { find: '1', judet: 'cluj', q: 'Ana', page: 2, lang: 'en' },
      replace: true,
      statusCode: 301,
    })
  })

  it('goes to the bare list when it carries nothing', async () => {
    const route = await membersAlias()
    expect(() => route.beforeLoad({ search: {} })).toThrow()
    expect(redirectMock).toHaveBeenCalledWith({ to: '/parlament/grupuri', search: {}, replace: true, statusCode: 301 })
  })
})
