import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LegalActDetail } from '@/schemas/legal'
import { legalReaderSearchSchema } from '@/schemas/legal-search'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { legalActDetailFixture } from '../mocks/fixtures/legal-act-detail'
import { ActChangesSince } from './act-changes-since'
import { ACT_TITLE_ID } from './reader/act-page-grid'

/** The question on a router of its own, with the app's codec and the page's schema: the address is all it remembers. */

const ACTS: Readonly<Record<string, LegalActDetail>> = {
  '1': { ...legalActDetailFixture, actId: '1', timelineComplete: true, timeline: [{ label: 'modificare prin Legea nr. 2/2026', effectiveDate: '2026-02-01', eventSource: 'portal', kind: 'amendment', relatedActId: '2' }] },
  '2': { ...legalActDetailFixture, actId: '2', timelineComplete: true, timeline: [] },
}

async function open(address: string) {
  const root = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const act = createRoute({
    getParentRoute: () => root,
    path: '/legislation/acts/$actId',
    validateSearch: legalReaderSearchSchema,
    component: function ActPage() {
      const { actId } = act.useParams()
      const { de } = act.useSearch()
      return (
        <>
          <h1 id={ACT_TITLE_ID} tabIndex={-1}>{`Actul ${actId}`}</h1>
          <ActChangesSince key={actId} act={ACTS[actId] as LegalActDetail} since={de} today="2026-12-31" />
        </>
      )
    },
  })
  const router = createRouter({ routeTree: root.addChildren([act]), history: createMemoryHistory({ initialEntries: [address] }), parseSearch: parseAppSearch, stringifySearch: stringifyAppSearch })
  await router.load()
  render(<RouterProvider router={router as never} />)
  return router
}
const field = () => screen.getByLabelText<HTMLInputElement>('De la data de')
const said = () => screen.getByRole('status').textContent

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T10:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the day in the address of an act’s page', () => {
  it('is asked beside the text and the provision, and goes and comes with Back and Forward', async () => {
    const router = await open('/legislation/acts/1?lang=en&doc=f900011&nod=%221.10%22')
    fireEvent.change(field(), { target: { value: '2026-01-01' } })
    fireEvent.submit(field().form as HTMLFormElement)
    await waitFor(() => expect(said()).toBe('De la January 1, 2026 până azi: o schimbare înregistrată.'))
    expect(router.state.location.search).toMatchObject({ lang: 'en', doc: 'f900011', nod: '1.10', de: '2026-01-01' })
    router.history.back()
    await waitFor(() => expect(said()).toBe(''))
    expect(field().value).toBe('')
    router.history.forward()
    await waitFor(() => expect(field().value).toBe('2026-01-01'))
  })

  it('is cleared with the focus kept: on the field, or on the act’s title where nothing is left to ask', async () => {
    const router = await open('/legislation/acts/1?de=2026-01-01')
    // The address without the day is another one: the link to it is not the page the reader is on.
    expect(screen.getByRole('link', { name: 'Șterge data' })).not.toHaveAttribute('aria-current')
    screen.getByRole('link', { name: 'Șterge data' }).focus()
    fireEvent.click(screen.getByRole('link', { name: 'Șterge data' }))
    await waitFor(() => expect(field()).toHaveFocus())
    expect(router.state.location.searchStr).toBe('')

    await router.navigate({ to: '/legislation/acts/$actId', params: { actId: '2' }, search: { de: '2026-01-01' } as never })
    await waitFor(() => expect(said()).toMatch(/nu apar schimbări/u))
    // Also by emptying the field and asking.
    fireEvent.change(field(), { target: { value: '' } })
    field().focus()
    fireEvent.submit(field().form as HTMLFormElement)
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(screen.queryByLabelText('De la data de')).toBeNull()
  })

  it('leaves the focus alone after a click that opened the address without it in another tab', async () => {
    const router = await open('/legislation/acts/1?de=2026-01-01')
    fireEvent.click(screen.getByRole('link', { name: 'Șterge data' }), { ctrlKey: true })
    expect(router.state.location.searchStr).toBe('?de=2026-01-01')
    await router.navigate({ to: '.', search: { de: '2026-03-01' } as never })
    await waitFor(() => expect(field().value).toBe('2026-03-01'))
    expect(document.body).toHaveFocus()
  })

  it('stays with its act: the act that made a change opens without it, in the reader’s language', async () => {
    const router = await open('/legislation/acts/1?lang=en&doc=f900011&de=2026-01-01')
    fireEvent.click(screen.getByRole('link', { name: 'modificare prin Legea nr. 2/2026' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Actul 2'))
    expect(router.state.location.href).toBe('/legislation/acts/2?lang=en')
  })
})
