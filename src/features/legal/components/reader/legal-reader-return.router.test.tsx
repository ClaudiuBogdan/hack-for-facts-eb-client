import { createMemoryHistory, createRootRoute, createRoute, createRouter, Link, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { legalReaderSearchSchema } from '@/schemas/legal-search'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { act, fireEvent, render, screen, waitFor } from '@/test/test-utils'
import type { LegalRenderData } from '../../lib/tldf/schemas'
import { legalActDetailV2Fixture } from '../../mocks/fixtures/legal-act-detail'
import { ActReadingLayout } from './legal-reader-page'

/** The reader on a router of its own, which keeps the places of the entries left: half of what tells a return from a link. */

vi.mock('../../api/legal-outline-api', () => ({ fetchLegalOutline: vi.fn(async () => []) }))
vi.mock('../../api/legal-render-api', async () => {
  const { readFileSync } = await import('node:fs')
  const rows = JSON.parse(readFileSync('src/features/legal/mocks/fixtures/tldf/render-rows-v2-f900012.json', 'utf8')) as { tldf: Record<string, unknown> }[]
  return { fetchLegalRender: vi.fn(async (documentId: string) => ({ documentId, kind: 'envelope', chunkIndex: 0, chunkCount: 1, tldf: { ...rows[0]?.tldf, document_id: documentId } }) as unknown as LegalRenderData) }
})

import { fetchLegalRender } from '../../api/legal-render-api'

const NOD = '0.1.1.7'
const landed: string[] = []
const original = Element.prototype.scrollIntoView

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
    moveTo({ top: 5000 })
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
  await router.load()
  render(<RouterProvider router={router as never} />)
  return router
}
const text = () => waitFor(() => expect(document.getElementById(`tldf-${NOD}`)).not.toBeNull())
const otherPage = () => screen.findByRole('link', { name: 'la prevedere' })

describe('the way back to an act', () => {
  it.each([
    ['in the text', 900],
    ['at the act’s start', 0],
  ])('leads to the place left, %s, and a link to the provision', async (_where, place) => {
    const router = await open(`/act?nod=%22${NOD}%22`)
    await text()
    await waitFor(() => expect(landed).toEqual([`tldf-${NOD}`]))
    await settle()

    moveTo({ top: place })
    await settle()
    await act(() => router.navigate({ to: '/other' as never }))
    await otherPage()
    await settle()
    act(() => router.history.back())
    await text()
    await settle()
    expect(landed).toHaveLength(1)
    expect(window.scrollY).toBe(place)

    await act(() => router.navigate({ to: '/other' as never }))
    fireEvent.click(await otherPage())
    await text()
    await waitFor(() => expect(landed).toHaveLength(2))
  })

  it('leads to the provision when the text had not come before the page was left', async () => {
    const router = await open('/other')
    moveTo({ top: 700 })
    await settle()
    vi.mocked(fetchLegalRender).mockReturnValueOnce(new Promise(() => undefined))
    fireEvent.click(await otherPage())
    await screen.findByRole('status', { name: 'Se încarcă textul…' })
    // The router took the page to its top, and will keep that as the place left.
    await settle()
    expect(window.scrollY).toBe(0)
    act(() => router.history.back())
    await otherPage()
    await settle()
    act(() => router.history.forward())
    await text()
    await waitFor(() => expect(landed).toEqual([`tldf-${NOD}`]))
  })
})
