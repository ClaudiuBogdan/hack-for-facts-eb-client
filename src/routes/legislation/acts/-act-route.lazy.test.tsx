import { StrictMode, type ComponentType } from 'react'
import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADDRESS = '/legislation/acts/103524'
/** The router's location, as `useLocation` hands it to `select`. */
type Location = { readonly pathname: string; readonly searchStr: string; readonly hash: string; readonly href: string }
const at = (searchStr = '', hash = ''): Location => ({ pathname: ADDRESS, searchStr, hash, href: `${ADDRESS}${searchStr}${hash ? `#${hash}` : ''}` })
const state = vi.hoisted(() => ({
  loaderData: undefined as unknown,
  actId: '103524',
  search: {} as Record<string, string>,
  isFetching: false as false | 'beforeLoad' | 'loader',
  location: undefined as unknown,
  /** The route's `useLocation` selector, as last rendered: what it picks decides whether an address change re-renders. */
  select: undefined as ((location: never) => unknown) | undefined,
}))
const invalidate = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const pageProps = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({
    options,
    useParams: () => ({ actId: state.actId }),
    useSearch: () => state.search,
    useLoaderData: () => state.loaderData,
    useMatch: (options: { readonly select: (match: { readonly isFetching: false | 'beforeLoad' | 'loader' }) => unknown }) => options.select({ isFetching: state.isFetching }),
  }),
  useRouter: () => ({ invalidate, state: { location: state.location } }),
  useLocation: (options?: { readonly select?: (location: never) => unknown }) => {
    state.select = options?.select
    return options?.select ? options.select(state.location as never) : state.location
  },
}))

// The loader's word on quoting is the real router's test (`-act-route.router.test.tsx`): none here.
vi.mock('@tanstack/react-query', () => ({ skipToken: Symbol('skip'), useQuery: () => ({ data: undefined }) }))
vi.mock('@/features/legal/components/legal-act-page', () => ({
  LegalActPage: (props: Record<string, unknown>) => {
    pageProps(props)
    return null
  },
}))

import { Route } from './$actId.lazy'

const Page = (Route as unknown as { readonly options: { readonly component: ComponentType } }).options.component
const ACT = { actId: '103524', displayCitation: 'Legea nr. 2/2020' }
const lastProps = () => pageProps.mock.lastCall?.[0] as Record<string, unknown> | undefined
/** What the route's selector picks from a location: the same value for two locations means no re-render between them. */
const selected = (location: Location) => state.select?.(location as never)

beforeEach(() => {
  state.location = at()
  state.select = undefined
  state.isFetching = false
  state.actId = '103524'
  state.search = {}
  invalidate.mockReset()
  invalidate.mockImplementation(() => Promise.resolve())
  pageProps.mockReset()
})

describe('the changes since a day on the act page', () => {
  it('gets the day of the address and the day of the loader’s read, and neither before there is one', () => {
    state.loaderData = { ssrStatus: 'timed-out' }
    const view = render(<Page />)
    expect(lastProps()).not.toHaveProperty('since')
    expect(lastProps()).not.toHaveProperty('today')
    state.loaderData = { act: ACT, seo: {}, today: '2026-12-31' }
    state.search = { de: '2026-05-19' }
    view.rerender(<Page />)
    expect(lastProps()).toMatchObject({ since: '2026-05-19', today: '2026-12-31' })
  })
})

/** The quoting tool follows the server's signal; what an earlier opening kept of it does not count while it is read again. */
describe('whether the act page may offer its quoting tool', () => {
  const OPEN = { act: ACT, seo: {}, quotable: true }
  /** One page, through the states the router's match takes. */
  const page = () => {
    state.loaderData = OPEN
    const view = render(<Page />)
    return (isFetching: typeof state.isFetching, loaderData: unknown = state.loaderData) => {
      state.isFetching = isFetching
      state.loaderData = loaderData
      view.rerender(<Page />)
      return lastProps()?.quotable
    }
  }

  it('on an open act, and on no closed one', () => {
    const at = page()
    expect(at(false)).toBe(true)
    expect(at(false, { ...OPEN, quotable: false })).toBe(false)
  })

  it('stays through a jump within the page, which reads nothing again', () => {
    const at = page()
    expect(at('beforeLoad')).toBe(true)
    expect(at(false)).toBe(true)
  })

  it('not while the act is read again, and from the new answer on', () => {
    const at = page()
    expect(at('loader')).toBe(false)
    // The router hands the new answer over before it says that the read has ended.
    expect(at('loader', { ...OPEN })).toBe(true)
    expect(at(false)).toBe(true)
  })

  it('judges each act by its own answer, one opened after the other', () => {
    const at = page()
    expect(at('loader')).toBe(false)
    // Another act the router still holds, read again too.
    state.actId = '72159'
    const other = { ...OPEN }
    expect(at('loader', other)).toBe(false)
    expect(at(false)).toBe(false)
    expect(at(false, { ...OPEN })).toBe(true)
  })

  it('not on the old answer when that read was cancelled', () => {
    const at = page()
    expect(at('loader')).toBe(false)
    expect(at('beforeLoad')).toBe(false)
    expect(at(false)).toBe(false)
    expect(at('loader')).toBe(false)
    expect(at(false, { ...OPEN, quotable: false })).toBe(false)
  })
})

/**
 * After a server render past the SSR deadline the page reads the act itself (its skeleton meanwhile), and the loader
 * runs once more in the browser so the tab's title and head become the act's
 * (docs/superpowers/specs/2026-12-08-legislation-act-ssr-deadline-design.md).
 */
describe('the act page after a late server render', () => {
  it('passes no act to the page, and re-runs the loader once', async () => {
    state.loaderData = { ssrStatus: 'timed-out' }
    const view = render(<Page />)

    expect(lastProps()).toMatchObject({ actId: '103524' })
    expect(lastProps()?.initialAct).toBeUndefined()
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1))
    // A background reload would re-run `head` with the late data.
    expect(invalidate).toHaveBeenCalledWith({ sync: true })

    // A re-render with the same late answer starts no second re-run.
    view.rerender(<Page />)
    expect(invalidate).toHaveBeenCalledTimes(1)

    // The browser's re-run answers with the act: it reaches the page, and nothing reloads again.
    state.loaderData = { act: ACT, seo: {} }
    view.rerender(<Page />)
    expect(lastProps()?.initialAct).toBe(ACT)
    // Open only when the loader says so.
    expect(lastProps()?.quotable).toBe(false)
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('re-runs the loader once under StrictMode while the re-run is still pending', async () => {
    state.loaderData = { ssrStatus: 'timed-out' }
    invalidate.mockImplementation(() => new Promise(() => undefined))
    const view = render(
      <StrictMode>
        <Page />
      </StrictMode>,
    )
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1))
    view.rerender(
      <StrictMode>
        <Page />
      </StrictMode>,
    )
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('starts one more re-run when the address changes while the data is still late (review of 3e8eeb866)', async () => {
    // The reader moved (`?nod=`) while the re-run was pending: the router dropped that load and kept the late data.
    const late = { ssrStatus: 'timed-out' }
    state.loaderData = late
    invalidate.mockImplementation(() => new Promise(() => undefined))
    const view = render(<Page />)
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1))

    state.location = at('?nod=art_5')
    view.rerender(<Page />)
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2))
    expect(invalidate).toHaveBeenLastCalledWith({ sync: true })

    // The same late data at the same address: nothing more.
    view.rerender(<Page />)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(invalidate).toHaveBeenCalledTimes(2)
  })

  it('starts no second re-run for the same late data at the same address', async () => {
    state.loaderData = { ssrStatus: 'timed-out' }
    const view = render(<Page />)
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1))
    state.location = at()
    view.rerender(<Page />)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('starts no second re-run for a move within the page: the hash is not the address (independent review)', async () => {
    state.loaderData = { ssrStatus: 'timed-out' }
    invalidate.mockImplementation(() => new Promise(() => undefined))
    const view = render(<Page />)
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(1))

    // The skip link, a jump to the text.
    for (const hash of ['reader-content', 'act-text']) {
      state.location = at('', hash)
      view.rerender(<Page />)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(invalidate).toHaveBeenCalledTimes(1)
    // Late, the selector follows the path and the search only.
    expect(selected(at('', 'act-text'))).toBe(selected(at()))
    expect(selected(at('?nod=art_5'))).not.toBe(selected(at()))
  })

  it('does not follow the address when the render is not late: no re-render of the page on a move (independent review)', () => {
    state.loaderData = { act: ACT, seo: {} }
    render(<Page />)
    expect(state.select).toBeTypeOf('function')
    const here = selected(at())
    for (const location of [at('?nod=art_5'), at('', 'reader-content'), at('?doc=x', 'act-text'), { ...at(), pathname: '/legislation/acts/6753', href: '/legislation/acts/6753' }]) {
      expect(selected(location)).toBe(here)
    }
  })

  it('leaves an in-time render alone: the act goes to the page, no re-run', async () => {
    state.loaderData = { act: ACT, seo: {} }
    render(<Page />)
    expect(lastProps()?.initialAct).toBe(ACT)
    // Give an effect the chance to run.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('passes no act, and re-runs nothing, without loader data', async () => {
    state.loaderData = undefined
    render(<Page />)
    expect(lastProps()?.initialAct).toBeUndefined()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(invalidate).not.toHaveBeenCalled()
  })
})
