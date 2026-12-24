import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import type { EntitySearchNode } from '@/schemas/entities'
import { act, createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import { newGroupSearchSchema } from '../lib/new-group-search'
import { NewGroupPage } from './new-group-page'

const graphqlQueryMock = vi.hoisted(() => vi.fn())
const searchMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()), graphqlQuery: graphqlQueryMock }))
vi.mock('../api/group-institution-search', () => ({ searchGroupInstitutions: searchMock }))
vi.mock('@/lib/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }))

const CLUJ: EntitySearchNode = { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', is_uat: true, uat: { name: 'MUNICIPIUL CLUJ-NAPOCA', county_name: 'CLUJ' } }
const UNKNOWN = '999999991'

/** The page on its own address, over the app's search codec, with a root that keeps every key, as the app's root does. */
async function setup(address: string) {
  let answerSlowPage: () => void = () => undefined
  const rootRoute = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const history = createMemoryHistory({ initialEntries: ['/public-institutions', address] })
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      createRoute({ getParentRoute: () => rootRoute, path: '/entities/group/', validateSearch: newGroupSearchSchema, component: NewGroupPage }),
      createRoute({ getParentRoute: () => rootRoute, path: '/entities/group/$cuis', component: () => <p>Pagina grupului</p> }),
      createRoute({ getParentRoute: () => rootRoute, path: '/public-institutions', component: () => <p>Clasament</p> }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: '/slow',
        loader: () => new Promise<void>((resolve) => (answerSlowPage = resolve)),
        component: () => <p>Pagina lentă</p>,
      }),
    ]),
    history,
    parseSearch: parseAppSearch,
    stringifySearch: stringifyAppSearch,
  })
  const push = vi.spyOn(history, 'push')
  const replace = vi.spyOn(history, 'replace')
  render(<RouterProvider router={router as never} />, { queryClient: createTestQueryClient() })
  await screen.findByRole('heading', { level: 1, name: 'Grup nou de instituții' })
  return {
    router,
    push,
    replace,
    address: () => router.state.location.href,
    /** As the app's links go; not awaited, since a slow page answers later. */
    go: (to: string) =>
      act(async () => {
        void router.navigate({ to } as never)
      }),
    answerSlowPage: () => act(async () => answerSlowPage()),
  }
}

const field = () => screen.getByRole('combobox', { name: 'Caută după nume sau CUI' })
const nameField = () => screen.getByRole('textbox', { name: 'Numele grupului (opțional)' })
const paste = (text: string) => fireEvent.paste(field(), { clipboardData: { getData: () => text } })
const removeButtons = () => within(screen.getByRole('region', { name: 'Instituțiile din grup' })).queryAllByRole('button', { name: /^Scoate/u })
const action = () => screen.getByRole('link', { name: /Vezi bugetul/u })
const settle = () => act(async () => undefined)

beforeEach(() => {
  graphqlQueryMock.mockReset()
  graphqlQueryMock.mockImplementation(async (_query: string, { filter }: { readonly filter: { readonly cui: { readonly in: readonly string[] } } }) => ({
    referencePublicEntities: {
      edges: filter.cui.in.filter((cui) => cui !== UNKNOWN).map((cui) => ({ node: { cui, name: `INSTITUTIA ${cui}`, territory: { name: 'LOC', countyName: 'CLUJ' } } })),
    },
  }))
  searchMock.mockReset()
  searchMock.mockResolvedValue([CLUJ])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('NewGroupPage: the draft in the address', () => {
  it('opens empty, with its title, its sentence and the action off', async () => {
    await setup('/entities/group')

    expect(screen.getByText('Alege cel puțin două instituții publice și vezi-le veniturile și cheltuielile la un loc.')).toBeInTheDocument()
    expect(screen.getByText('Alege cel puțin două instituții.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Vezi bugetul/u })).toBeDisabled()
    expect(graphqlQueryMock).not.toHaveBeenCalled()
  })

  it('opens the draft the address holds', async () => {
    await setup('/entities/group?cuis=4305857-4485391-abc&name=Zona%20Cluj')

    expect(removeButtons()).toHaveLength(2)
    expect(nameField()).toHaveValue('Zona Cluj')
    // A part of the address that is no code is never shown.
    expect(document.body).not.toHaveTextContent('abc')
  })

  it.each([
    ['?cuis=4305857', 1, ''],
    ['?cuis=abc', 0, ''],
    ['?name=2e3', 0, '2e3'],
  ])('opens a hand-typed address: %s', async (search, count, name) => {
    await setup(`/entities/group${search}`)

    expect(removeButtons()).toHaveLength(count)
    expect(nameField()).toHaveValue(name)
  })

  it('reads 150 codes as 100, and says how many did not fit', async () => {
    const cuis = Array.from({ length: 150 }, (_, index) => String(1_000_001 + index))
    await setup(`/entities/group?cuis=${cuis.join('-')}`)

    expect(removeButtons()).toHaveLength(100)
    expect(screen.getByText('Un grup poate avea cel mult 100 de instituții. Ultimele 50 de coduri nu au mai încăput.')).toBeInTheDocument()
    for (const [, { filter }] of graphqlQueryMock.mock.calls as [string, { filter: { cui: { in: string[] } } }][]) expect(filter.cui.in).toHaveLength(100)
  })

  it('writes each change over the same step of the history, sorted, with the other keys kept', async () => {
    const user = userEvent.setup()
    const { address, push, replace } = await setup('/entities/group?lang=en')

    paste('4485391, 4305857')
    await settle()
    expect(address()).toBe('/entities/group?lang=en&cuis=4305857-4485391')
    // The list has the order it was pasted in: its first row is 4485391.
    await user.click(removeButtons()[0] as HTMLElement)
    await settle()
    expect(address()).toBe('/entities/group?lang=en&cuis=4305857')
    await user.click(removeButtons()[0] as HTMLElement)
    await settle()
    // The key leaves: the root's copy does not bring it back.
    expect(address()).toBe('/entities/group?lang=en')
    expect(replace).toHaveBeenCalledTimes(3)
    expect(push).not.toHaveBeenCalled()
  })

  it('follows „Șterge tot" and „Pune-le înapoi"', async () => {
    const user = userEvent.setup()
    const { address, push } = await setup('/entities/group?cuis=4305857-4485391&name=Zona')

    await user.click(screen.getByRole('button', { name: 'Șterge tot' }))
    await settle()
    expect(address()).toBe('/entities/group?name=Zona')
    await user.click(screen.getByRole('button', { name: 'Pune-le înapoi' }))
    await settle()

    expect(address()).toBe('/entities/group?name=Zona&cuis=4305857-4485391')
    expect(push).not.toHaveBeenCalled()
  })

  it('writes a pick at once', async () => {
    const user = userEvent.setup()
    const { address } = await setup('/entities/group?cuis=4485391')

    await user.type(field(), 'cluj')
    await user.click(await screen.findByRole('option'))
    await settle()

    expect(address()).toBe('/entities/group?cuis=4305857-4485391')
  })

  it('never writes a refused number, nor a code that is no institution once the list changes', async () => {
    const user = userEvent.setup()
    const { address } = await setup('/entities/group')

    paste(`4305857, 4485391, ${UNKNOWN}, 98765432109`)
    expect(await screen.findByRole('status')).toHaveTextContent('98765432109')
    expect(address()).not.toContain('98765432109')
    await user.click(removeButtons()[0] as HTMLElement)
    await settle()
    expect(address()).not.toContain(UNKNOWN)
  })
})

describe('NewGroupPage: the name', () => {
  it('writes the name after a pause, once', async () => {
    const { address, replace } = await setup('/entities/group?cuis=4305857-4485391')
    vi.useFakeTimers()

    fireEvent.change(nameField(), { target: { value: 'Zona' } })
    await act(async () => vi.advanceTimersByTime(300))
    fireEvent.change(nameField(), { target: { value: 'Zona Cluj ' } })
    await act(async () => vi.advanceTimersByTime(399))
    expect(replace).not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTime(1))

    expect(replace).toHaveBeenCalledTimes(1)
    expect(address()).toBe('/entities/group?cuis=4305857-4485391&name=Zona%20Cluj')
    expect(nameField()).toHaveValue('Zona Cluj ')
  })

  it('writes the name at once when the field is left, and not again', async () => {
    const { address, replace } = await setup('/entities/group?cuis=4305857-4485391')
    vi.useFakeTimers()

    fireEvent.change(nameField(), { target: { value: 'Zona' } })
    await act(async () => {
      fireEvent.blur(nameField())
    })
    expect(address()).toBe('/entities/group?cuis=4305857-4485391&name=Zona')
    await act(async () => vi.advanceTimersByTime(1_000))
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it('writes the waiting name with the next change of the list', async () => {
    const { address, replace } = await setup('/entities/group')
    vi.useFakeTimers()

    fireEvent.change(nameField(), { target: { value: 'Zona' } })
    await act(async () => {
      paste('4305857, 4485391')
    })
    await act(async () => vi.advanceTimersByTime(1_000))

    expect(address()).toBe('/entities/group?cuis=4305857-4485391&name=Zona')
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it('drops the waiting name when the reader goes back', async () => {
    const { router, address, replace } = await setup('/entities/group?cuis=4305857-4485391')
    vi.useFakeTimers()

    fireEvent.change(nameField(), { target: { value: 'Zona' } })
    await act(async () => router.history.back())
    await act(async () => vi.advanceTimersByTime(1_000))

    expect(address()).toBe('/public-institutions')
    expect(replace).not.toHaveBeenCalled()
  })

  it('keeps the draft on the screen, and drops the waiting name, while the next page still loads', async () => {
    const { go, address, replace, answerSlowPage } = await setup('/entities/group?cuis=4305857-4485391&name=Unu')
    // The picking order, not the address's.
    paste('4485243, 1000001')
    await settle()
    const order = removeButtons().map((button) => button.getAttribute('aria-label'))
    replace.mockClear()
    vi.useFakeTimers()

    fireEvent.change(nameField(), { target: { value: 'Zona' } })
    await go('/slow')
    await act(async () => vi.advanceTimersByTime(500))

    expect(address()).toBe('/slow')
    expect(replace).not.toHaveBeenCalled()
    expect(nameField()).toHaveValue('Zona')
    expect(removeButtons().map((button) => button.getAttribute('aria-label'))).toEqual(order)
    // Nor does a change of the list reach the next page's address.
    fireEvent.click(removeButtons()[0] as HTMLElement)
    await settle()
    expect(address()).toBe('/slow')
    vi.useRealTimers()
    await answerSlowPage()
    expect(await screen.findByText('Pagina lentă')).toBeInTheDocument()
  })
})

describe('NewGroupPage: another history entry', () => {
  /** Two drafts in the history: the first one, the ranking, then the second, on the screen. */
  async function twoDrafts() {
    const page = await setup('/entities/group?cuis=4305857-4485391&name=Unu')
    await page.go('/public-institutions')
    await page.go('/entities/group')
    expect(removeButtons()).toHaveLength(0)
    return page
  }

  it('shows the draft of the entry it returns to, and an edit keeps it', async () => {
    const { router, address } = await twoDrafts()

    await act(async () => router.history.go(-2))
    expect(removeButtons()).toHaveLength(2)
    expect(nameField()).toHaveValue('Unu')

    fireEvent.change(nameField(), { target: { value: 'Doi' } })
    fireEvent.blur(nameField())
    await settle()
    expect(address()).toBe('/entities/group?cuis=4305857-4485391&name=Doi')
  })

  it('never writes the name typed in one entry into another', async () => {
    const { router, address, replace } = await twoDrafts()
    vi.useFakeTimers()

    fireEvent.change(nameField(), { target: { value: 'Doi' } })
    await act(async () => router.history.go(-2))
    await act(async () => vi.advanceTimersByTime(1_000))

    expect(address()).toBe('/entities/group?cuis=4305857-4485391&name=Unu')
    expect(replace).not.toHaveBeenCalled()
  })

  it('opens empty from a link to the bare page while a draft is open', async () => {
    const { go } = await setup('/entities/group?cuis=4305857-4485391&name=Unu')

    await go('/entities/group')

    expect(removeButtons()).toHaveLength(0)
    expect(nameField()).toHaveValue('')
  })

  it('keeps the picking order and the newest draft through its own writes', async () => {
    const { address } = await setup('/entities/group?cuis=4485391')

    paste('4305857, 4485243')
    paste('1000001, 1000002')
    await settle()

    expect(removeButtons().map((button) => button.getAttribute('aria-label')?.replace(/\D/gu, ''))).toEqual(['1000001', '1000002', '4305857', '4485243', '4485391'])
    expect(address()).toBe('/entities/group?cuis=1000001-1000002-4305857-4485243-4485391')
  })
})

describe('NewGroupPage: the action', () => {
  it('is one link and one button at most, for every width', async () => {
    await setup('/entities/group?cuis=4305857-4485391')
    // On a phone it says less; both name what opens.
    expect(screen.getAllByRole('link', { name: /Vezi bugetul/u, hidden: true })).toHaveLength(1)
    expect(within(action()).getByText('Vezi bugetul')).toHaveClass('md:hidden')
    expect(within(action()).getByText('Vezi bugetul grupului')).toHaveClass('hidden', 'md:inline')
    fireEvent.click(removeButtons()[0] as HTMLElement)
    await settle()
    expect(screen.queryByRole('link', { name: /Vezi bugetul/u, hidden: true })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Vezi bugetul/u, hidden: true })).toHaveLength(1)
  })

  it('opens the group’s page: the codes sorted, the name and the language, no other key', async () => {
    const user = userEvent.setup()
    const { address, push } = await setup('/entities/group?lang=en&cuis=4485391-4305857&name=Zona%20Cluj&year=2024')

    expect(action()).toHaveAttribute('href', '/entities/group/4305857-4485391?lang=en&name=Zona%20Cluj')
    await user.click(action())

    expect(await screen.findByText('Pagina grupului')).toBeInTheDocument()
    expect(address()).toBe('/entities/group/4305857-4485391?lang=en&name=Zona%20Cluj')
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('leaves out a code that is no institution', async () => {
    await setup(`/entities/group?cuis=4305857-4485391-${UNKNOWN}`)
    await screen.findByRole('status')
    expect(action()).toHaveAttribute('href', '/entities/group/4305857-4485391')
  })

  it('is off when one of two codes is no institution', async () => {
    await setup(`/entities/group?cuis=4305857-${UNKNOWN}`)
    await screen.findByRole('status')
    expect(screen.getByRole('button', { name: /Vezi bugetul/u })).toBeDisabled()
    expect(screen.getByText('Mai alege o instituție.')).toBeInTheDocument()
  })
})
