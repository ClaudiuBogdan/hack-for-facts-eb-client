import { StrictMode, type ComponentType } from 'react'
import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADDRESS = '/legislation/acts/103524'
const state = vi.hoisted(() => ({ loaderData: undefined as unknown, location: { href: '/legislation/acts/103524' } }))
const invalidate = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const pageProps = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({
    options,
    useParams: () => ({ actId: '103524' }),
    useSearch: () => ({}),
    useLoaderData: () => state.loaderData,
  }),
  useRouter: () => ({ invalidate, state: { location: state.location } }),
  useLocation: (options?: { readonly select?: (location: { readonly href: string }) => unknown }) =>
    options?.select ? options.select(state.location) : state.location,
}))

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

beforeEach(() => {
  state.location = { href: ADDRESS }
  invalidate.mockReset()
  invalidate.mockImplementation(() => Promise.resolve())
  pageProps.mockReset()
})

/**
 * After a server render past the SSR deadline the page reads the act itself (its skeleton meanwhile), and the loader
 * runs once more in the browser so the tab's title and head become the act's
 * (docs/superpowers/specs/2026-12-08-legislation-act-ssr-deadline-design.md).
 */
describe('the act page after a late server render', () => {
  it('passes no act to the page, and re-runs the loader once', async () => {
    state.loaderData = { ssrStatus: 'timed-out', siteUrl: 'https://transparenta.eu' }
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
    state.loaderData = { act: ACT, seo: {}, siteUrl: 'https://transparenta.eu' }
    view.rerender(<Page />)
    expect(lastProps()?.initialAct).toBe(ACT)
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

    state.location = { href: `${ADDRESS}?nod=art_5` }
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
    state.location = { href: ADDRESS }
    view.rerender(<Page />)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('leaves an in-time render alone: the act goes to the page, no re-run', async () => {
    state.loaderData = { act: ACT, seo: {}, siteUrl: 'https://transparenta.eu' }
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
