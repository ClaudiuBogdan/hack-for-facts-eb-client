import { createMemoryHistory, createRootRoute, createRoute, createRouter, Link, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { legalReaderSearchSchema } from '@/schemas/legal-search'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { act, fireEvent, render, screen, waitFor } from '@/test/test-utils'
import type { LegalRenderData } from '../../lib/tldf/schemas'
import { legalActDetailV2Fixture } from '../../mocks/fixtures/legal-act-detail'
import { ActReadingLayout } from './legal-reader-page'

/** The reader on a router of its own, which keeps the places of the entries left: half of what tells a return from a link. */

/** The answer to the last request for a text. It comes over the network, after the router has put the reader in place. */
let sendText: () => void = () => undefined
vi.mock('../../api/legal-outline-api', () => ({ fetchLegalOutline: vi.fn(async () => []) }))
vi.mock('../../api/legal-render-api', async () => {
  const { readFileSync } = await import('node:fs')
  const rows = JSON.parse(readFileSync('src/features/legal/mocks/fixtures/tldf/render-rows-v2-f900012.json', 'utf8')) as { tldf: Record<string, unknown> }[]
  return {
    fetchLegalRender: (documentId: string) =>
      new Promise((resolve) => {
        sendText = () => resolve({ documentId, kind: 'envelope', chunkIndex: 0, chunkCount: 1, tldf: { ...rows[0]?.tldf, document_id: documentId } } as unknown as LegalRenderData)
      }),
  }
})

const NOD = '0.1.1.7'
/** Where the provision stands in the window's eyes. */
const PROVISION = 5000
const original = Element.prototype.scrollIntoView
const landed: string[] = []

/** The window moves, and like a browser says so a little later. */
const moveTo = ({ top }: { readonly top: number }) => {
  if (window.scrollY === top) return
  vi.stubGlobal('scrollY', top)
  setTimeout(() => fireEvent.scroll(document))
}
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

beforeEach(() => {
  landed.length = 0
  vi.stubGlobal('scrollY', 0)
  vi.stubGlobal('scrollTo', moveTo)
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    landed.push(this.id)
    moveTo({ top: PROVISION })
  }
})
afterEach(() => {
  vi.unstubAllGlobals()
  Element.prototype.scrollIntoView = original
})

const open = async (address: string) => {
  const root = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const actRoute = createRoute({
    getParentRoute: () => root,
    path: '/act',
    validateSearch: legalReaderSearchSchema,
    component: function ActPage() {
      const { nod } = actRoute.useSearch()
      return <ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} {...(nod !== undefined && { nod })} />
    },
  })
  const other = createRoute({ getParentRoute: () => root, path: '/other', component: () => <Link to={'/act' as never} search={{ nod: NOD } as never}>{'la prevedere'}</Link> })
  const router = createRouter({
    routeTree: root.addChildren([actRoute, other]),
    history: createMemoryHistory({ initialEntries: [address] }),
    parseSearch: parseAppSearch,
    stringifySearch: stringifyAppSearch,
    scrollRestoration: true,
  })
  // The pages this router has drawn, each after it has put the reader in place: its own listener came first.
  const drawn: string[] = []
  router.subscribe('onRendered', ({ toLocation }) => void drawn.push(toLocation.pathname))
  await router.load()
  render(<RouterProvider router={router as never} />)
  return {
    router,
    /** Waits until that many pages were drawn, the last one this. */
    placed: async (pages: number, pathname: string) => {
      await waitFor(() => expect(drawn).toHaveLength(pages))
      expect(drawn[pages - 1]).toBe(pathname)
      await settle()
    },
  }
}
const text = async () => {
  await act(async () => sendText())
  await waitFor(() => expect(document.getElementById(`tldf-${NOD}`)).not.toBeNull())
  await settle()
}
const follow = async () => fireEvent.click(await screen.findByRole('link', { name: 'la prevedere' }))

describe('the way back to an act', () => {
  it.each([
    ['in the text', 900],
    ['at the act’s start', 0],
  ])('leads to the place left, %s, and a link to the provision', async (_where, place) => {
    const { router, placed } = await open(`/act?nod=%22${NOD}%22`)
    await placed(1, '/act')
    await text()
    expect(landed).toEqual([`tldf-${NOD}`])

    moveTo({ top: place })
    await settle()
    await act(() => router.navigate({ to: '/other' as never }))
    await placed(2, '/other')
    act(() => router.history.back())
    await placed(3, '/act')
    await text()
    expect(landed).toHaveLength(1)
    expect(window.scrollY).toBe(place)

    await act(() => router.navigate({ to: '/other' as never }))
    await placed(4, '/other')
    await follow()
    await placed(5, '/act')
    await text()
    expect(landed).toHaveLength(2)
    expect(window.scrollY).toBe(PROVISION)
  })

  it('leads to the provision when the text had not come before the page was left', async () => {
    const { router, placed } = await open('/other')
    await placed(1, '/other')
    moveTo({ top: 700 })
    await settle()
    await follow()
    // The router takes the page to its top, and will keep that as the place left.
    await placed(2, '/act')
    expect(window.scrollY).toBe(0)
    act(() => router.history.back())
    await placed(3, '/other')
    act(() => router.history.forward())
    await placed(4, '/act')
    await text()
    expect(landed).toEqual([`tldf-${NOD}`])
    expect(window.scrollY).toBe(PROVISION)
  })
})
