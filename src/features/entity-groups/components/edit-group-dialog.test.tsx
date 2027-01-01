import { Suspense, use, useState } from 'react'
import { createBrowserHistory, createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider, useLoaderData } from '@tanstack/react-router'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import type { EntitySearchNode } from '@/schemas/entities'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { parseGroupCuis } from '../lib/group-address'
import { groupSearchSchema } from '../lib/group-search'
import { GroupPage } from './group-page'

const graphqlQueryMock = vi.hoisted(() => vi.fn())
const searchMock = vi.hoisted(() => vi.fn())
/** Called at each render of a section of the page behind the window. */
const sectionRendered = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()), graphqlQuery: graphqlQueryMock }))
vi.mock('../api/group-institution-search', () => ({ searchGroupInstitutions: searchMock }))
vi.mock('@/lib/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }))
// No figure is under test here: the money reads stay on their way, and the sections that draw them stand aside.
vi.mock('@/lib/api/charts', () => ({ getChartAnalytics: () => new Promise(() => undefined) }))
vi.mock('@/lib/api/entity-analytics', () => ({ fetchEntityAnalytics: () => new Promise(() => undefined), fetchCompleteAggregatedLineItems: () => new Promise(() => undefined) }))
vi.mock('@/components/entities/EntityFinancialTrends', () => ({ EntityFinancialTrends: () => null }))
vi.mock('./group-breakdown', () => ({
  GroupBreakdown: () => {
    sectionRendered()
    return null
  },
}))
vi.mock('./group-map', () => ({ GroupMapSection: () => null }))

const APAHIDA: EntitySearchNode = { cui: '4485243', name: 'COMUNA APAHIDA', is_uat: true, uat: { name: 'COMUNA APAHIDA', county_name: 'CLUJ' } }
const NAMES: Readonly<Record<string, string>> = { '4305857': 'MUNICIPIUL CLUJ-NAPOCA', '4485243': 'COMUNA APAHIDA', '4485391': 'COMUNA FLORESTI' }
const UNKNOWN = '999999991'
const TWO = '/entities/group/4305857-4485391'
const THREE = '/entities/group/4305857-4485243-4485391'

const identityAnswer = (cuis: readonly string[]) => ({
  referencePublicEntities: {
    edges: cuis.flatMap((cui) => (NAMES[cui] === undefined ? [] : [{ node: { cui, name: NAMES[cui], territory: { name: 'LOC', countyName: 'CLUJ' } } }])),
  },
})

/** A part of the page whose code can come late: until it does, React hides the whole page and disconnects its refs and effects. */
let suspendPage: (code: Promise<void>) => void
function LatePart() {
  const [code, setCode] = useState<Promise<void> | null>(null)
  suspendPage = setCode
  if (code !== null) use(code)
  return null
}

/** As the app's route: the codes come from the loader, so the page before stays while the next one opens. */
function GroupRoute() {
  const { cuis } = useLoaderData({ strict: false }) as unknown as { readonly cuis: readonly string[] }
  return (
    <Suspense>
      <LatePart />
      <button type="button">Meniul site-ului</button>
      <GroupPage cuis={cuis} tooMany={false} />
    </Suspense>
  )
}

/** The document's own history, as in the app: only it asks before Back and Forward (the one in memory asks before a link alone). */
function documentHistory(entries: readonly string[]) {
  const [first = '/', ...rest] = entries
  window.history.pushState(null, '', first)
  const history = createBrowserHistory()
  for (const entry of rest) {
    history.push(entry)
    history.flush()
  }
  leaveDocumentHistory = () => history.destroy()
  return history
}
let leaveDocumentHistory: () => void = () => undefined
afterEach(() => {
  leaveDocumentHistory()
  leaveDocumentHistory = () => undefined
})

type Setup = {
  /** The step of the history before the group's page, or the steps. */
  readonly before?: string | readonly string[]
  readonly history?: 'memory' | 'document'
}

/** The group page on its own address, over the app's search codec, with a root that keeps every key, as the app's root does. */
async function setup(address: string, { before = '/public-institutions', history: kind = 'memory' }: Setup = {}) {
  let loading: Promise<void> | undefined
  const rootRoute = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const groupRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/entities/group/$cuis',
    validateSearch: groupSearchSchema,
    loader: async ({ params }) => {
      await loading
      return parseGroupCuis(params.cuis)
    },
    component: GroupRoute,
  })
  const entries = [before, address].flat()
  const history = kind === 'document' ? documentHistory(entries) : createMemoryHistory({ initialEntries: entries })
  const router = createRouter({
    routeTree: rootRoute.addChildren([groupRoute, createRoute({ getParentRoute: () => rootRoute, path: '/public-institutions', component: () => <p>Clasament</p> })]),
    history,
    parseSearch: parseAppSearch,
    stringifySearch: stringifyAppSearch,
  })
  const push = vi.spyOn(history, 'push')
  const replace = vi.spyOn(history, 'replace')
  // A press outside lands on the page behind, which Radix keeps from the pointer while the window is open.
  const user = userEvent.setup({ pointerEventsCheck: 0 })
  render(<RouterProvider router={router as never} />, { queryClient: createTestQueryClient() })
  return {
    user,
    push,
    replace,
    address: () => router.state.location.href,
    go: (delta: number) => act(async () => history.go(delta)),
    /** As a link of the page, or its menu, goes. */
    follow: (to: string) =>
      act(async () => {
        void router.navigate({ to } as never)
      }),
    /** The next pages wait until the returned function is called. */
    holdPages: () => {
      let release: () => void = () => undefined
      loading = new Promise<void>((resolve) => (release = resolve))
      return () => act(async () => release())
    },
  }
}

const editButton = () => screen.findByRole('button', { name: 'Modifică grupul' })
const dialog = () => screen.queryByRole('dialog', { name: 'Modifică grupul' })
const inDialog = () => within(screen.getByRole('dialog', { name: 'Modifică grupul' }))
// While the results are open, Base UI hides the rest of the window from assistive tech.
const showButton = () => inDialog().getByRole('button', { name: 'Arată grupul', hidden: true })
const field = () => inDialog().getByRole('combobox', { name: 'Caută după nume sau CUI' })
const nameField = () => inDialog().getByRole('textbox', { name: 'Numele grupului (opțional)', hidden: true })
const removeButtons = () => inDialog().queryAllByRole('button', { name: /^Scoate/u, hidden: true })
const result = () => inDialog().findByRole('option')
const clearSearch = () => inDialog().getByRole('button', { name: 'Șterge căutarea', hidden: true })
const question = () => screen.queryByRole('alertdialog', { name: 'Renunți la modificări?' })
const keepEditing = () => within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Continuă modificarea' })
const discard = () => within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Renunță la ele' })
const paste = (text: string) => fireEvent.paste(field(), { clipboardData: { getData: () => text } })

beforeEach(() => {
  graphqlQueryMock.mockReset()
  graphqlQueryMock.mockImplementation(async (_query: string, { filter }: { readonly filter: { readonly cui: { readonly in: readonly string[] } } }) =>
    identityAnswer(filter.cui.in),
  )
  sectionRendered.mockReset()
  searchMock.mockReset()
  searchMock.mockResolvedValue([APAHIDA])
})

const WAYS_OUT = [
  ['„Renunță"', (user: ReturnType<typeof userEvent.setup>) => user.click(inDialog().getByRole('button', { name: 'Renunță' }))],
  ['the ✕', (user: ReturnType<typeof userEvent.setup>) => user.click(inDialog().getByRole('button', { name: 'Close' }))],
  ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
  ['a press outside', (user: ReturnType<typeof userEvent.setup>) => user.click(document.body)],
] as const

describe('„Modifică grupul": the draft', () => {
  it('starts from the group on the page, named without another read, with „Arată grupul" off', async () => {
    const { user } = await setup(`${TWO}?name=Zona%20Cluj`)

    await user.click(await editButton())

    expect(inDialog().getByText('Municipiul Cluj-Napoca')).toBeInTheDocument()
    expect(inDialog().getByText('4485391')).toBeInTheDocument()
    expect(inDialog().getAllByText('Loc · Jud. Cluj')).toHaveLength(2)
    expect(nameField()).toHaveValue('Zona Cluj')
    expect(showButton()).toBeDisabled()
    expect(graphqlQueryMock.mock.calls.filter(([query]) => String(query).includes('EntityGroupIdentity'))).toHaveLength(1)
  })

  it('turns „Arată grupul" on with a change, and off again when the change is undone', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())

    await user.type(nameField(), 'Z')
    expect(showButton()).toBeEnabled()
    await user.clear(nameField())
    expect(showButton()).toBeDisabled()
  })

  it('keeps „Arată grupul" off under two institutions, and says why', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())

    await user.click(removeButtons()[0] as HTMLElement)

    expect(showButton()).toBeDisabled()
    expect(inDialog().getByText('Mai alege o instituție.')).toBeInTheDocument()
  })

  it('leaves out a code the page named as unknown, and stays off until something else changes', async () => {
    const { user, address } = await setup(`${TWO}-${UNKNOWN}`)
    await user.click(await editButton())

    expect(removeButtons()).toHaveLength(2)
    expect(showButton()).toBeDisabled()
    await user.type(nameField(), 'Zona')
    await user.click(showButton())

    await waitFor(() => expect(address()).toBe(`${TWO}?name=Zona`))
  })

  it.each(WAYS_OUT)('is dropped by %s and „Renunță la ele": the address stays, the focus returns, and the next opening starts again', async (_case, leave) => {
    const { user, address, push, replace } = await setup(`${TWO}?name=Zona`)
    await user.click(await editButton())
    paste('4485243, 4305857')
    await user.type(nameField(), ' nouă')
    expect(removeButtons()).toHaveLength(3)

    await leave(user)
    await user.click(discard())

    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(question()).not.toBeInTheDocument()
    await waitFor(async () => expect(await editButton()).toHaveFocus())
    expect(address()).toBe(`${TWO}?name=Zona`)
    expect(push).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()

    await user.click(await editButton())
    expect(removeButtons()).toHaveLength(2)
    expect(nameField()).toHaveValue('Zona')
  })

  it('draws „Arată grupul" once, for every width', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    expect(screen.getAllByText('Arată grupul')).toHaveLength(1)
    expect(screen.getAllByText('Renunță')).toHaveLength(1)
  })
})

describe('„Modifică grupul": what is behind it', () => {
  it('is out of a screen reader’s reach, also a part that loads later; the question is not, though it stands outside the window', async () => {
    const { user } = await setup(THREE)
    await user.click(await editButton())
    const opened = dialog()
    expect(opened).toHaveAttribute('aria-modal', 'true')

    await user.click(inDialog().getByRole('button', { name: 'Scoate Comuna Apahida' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('alertdialog')).toHaveAttribute('aria-modal', 'true')
    expect(opened).toHaveAttribute('aria-modal', 'false')

    await user.click(screen.getByRole('button', { name: 'Continuă modificarea' }))
    expect(opened).toHaveAttribute('aria-modal', 'true')
  })
})

describe('„Modifică grupul": the focus as it opens', () => {
  const screenIs = (phone: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: phone && query.includes('max-width: 767px'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['a wide screen goes to the search', false],
    ['a phone, whose keyboard would cover the group, stays on the window', true],
  ])('on %s', async (_case, phone) => {
    screenIs(phone)
    const { user } = await setup(TWO)
    await user.click(await editButton())
    expect(phone ? dialog() : field()).toHaveFocus()
  })

  it('stays in the open window when the page behind is hidden for a moment, as a part of it still loads', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    let answer: () => void = () => undefined

    await act(async () => suspendPage(new Promise((resolve) => (answer = resolve))))
    await act(async () => answer())
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)))

    expect(dialog()).toBeInTheDocument()
    expect(field()).toHaveFocus()
  })

  it('keeps the same results drawn while the page behind is hidden for a moment', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    await user.type(field(), 'apahida')
    const row = await result()
    let answer: () => void = () => undefined

    await act(async () => suspendPage(new Promise((resolve) => (answer = resolve))))
    expect(row).toBeInTheDocument()
    await act(async () => answer())

    expect(await result()).toBe(row)
  })
})

describe('„Modifică grupul": the search', () => {
  it('draws its results in the window, so a press on one is no press outside: the group grows and nothing is asked', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    // Already changed: a press outside would ask.
    await user.type(nameField(), 'Zona')
    await user.type(field(), 'apahida')

    await user.click(await result())

    expect(removeButtons()).toHaveLength(3)
    expect(question()).not.toBeInTheDocument()
    expect(field()).toHaveFocus()
    // Pressed again it goes, as quietly.
    await user.click(await result())
    expect(removeButtons()).toHaveLength(2)
    expect(question()).not.toBeInTheDocument()
    expect(dialog()).toBeInTheDocument()
  })

  it.each([
    ['its results', 'apahida', async () => [APAHIDA], () => result()],
    ['a search on its way', 'apahida', () => new Promise(() => undefined), () => inDialog().findByText('Se caută.')],
    ['„nothing found"', 'apahida', async () => [], () => inDialog().findByText(/^Niciun rezultat pentru/u)],
    ['a hint for a short text', 'ap', async () => [APAHIDA], () => inDialog().findByText('Încă un caracter pentru a căuta.')],
  ])('closes the list with %s on Escape, then empties the text, then leaves, and asks', async (_case, text, answer, drawn) => {
    searchMock.mockImplementation(answer)
    const { user } = await setup(TWO)
    await user.click(await editButton())
    paste('4485243, 4305857')
    await user.type(field(), text)
    await drawn()
    expect(field()).toHaveAttribute('aria-expanded', 'true')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(field()).toHaveAttribute('aria-expanded', 'false'))
    expect(field()).toHaveValue(text)
    expect(field()).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(field()).toHaveValue('')
    expect(field()).toHaveFocus()
    expect(question()).not.toBeInTheDocument()
    expect(removeButtons()).toHaveLength(3)

    await user.keyboard('{Escape}')
    await user.click(discard())
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
  })

  it('goes the same way from the field’s ✕ and from the foot of the list, and never loses the focus', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    await user.type(field(), 'apahida')
    await result()
    act(() => inDialog().getByText('Gata').focus())

    await user.keyboard('{Escape}')
    await waitFor(() => expect(field()).toHaveAttribute('aria-expanded', 'false'))
    await waitFor(() => expect(field()).toHaveFocus())
    expect(field()).toHaveValue('apahida')

    act(() => clearSearch().focus())
    await user.keyboard('{Escape}')
    expect(dialog()).toBeInTheDocument()
    expect(field()).toHaveValue('')
    expect(field()).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
  })

  it.each([
    ['its results', 'apahida', async () => [APAHIDA], () => result()],
    ['„nothing found"', 'apahida', async () => [], () => inDialog().findByText(/^Niciun rezultat pentru/u)],
    ['a hint for a short text', 'ap', async () => [APAHIDA], () => inDialog().findByText('Încă un caracter pentru a căuta.')],
  ])('goes on to the next control with Tab from the open list with %s, and back with Shift+Tab', async (_case, text, answer, drawn) => {
    searchMock.mockImplementation(answer)
    const { user } = await setup(TWO)
    await user.click(await editButton())
    await user.type(field(), text)
    await drawn()

    await user.tab()
    // The window takes a focus it finds lost only after the nodes have gone.
    await act(async () => undefined)
    expect(clearSearch()).toHaveFocus()
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    await user.tab()
    expect(nameField()).toHaveFocus()
    await user.tab({ shift: true })
    await user.tab({ shift: true })
    expect(field()).toHaveFocus()
  })

  it('leaves on the first Escape from the rest of the window, whatever text the search still has', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    const search = field()
    await user.type(search, 'apahida')
    await user.click(await result())
    await user.keyboard('{Escape}')
    await user.click(nameField())

    await user.keyboard('{Escape}')

    expect(question()).toBeInTheDocument()
    expect(search).toHaveValue('apahida')
  })
})

describe('„Modifică grupul": the question before changes are dropped', () => {
  it.each(WAYS_OUT)('is not asked by %s when nothing changed', async (_case, leave) => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    // Changed and changed back: the same group.
    await user.type(nameField(), 'Z')
    await user.clear(nameField())

    await leave(user)

    expect(question()).not.toBeInTheDocument()
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
  })

  it.each(WAYS_OUT)('is asked by %s, and „Continuă modificarea" leaves everything as it was', async (_case, leave) => {
    const { user, address, push } = await setup(TWO)
    await user.click(await editButton())
    paste('4485243, 4305857')
    await user.type(nameField(), 'Zona')

    await leave(user)
    expect(question()).toHaveAccessibleDescription('Grupul rămâne cum era.')
    expect(keepEditing()).toHaveFocus()
    await user.click(keepEditing())

    await waitFor(() => expect(question()).not.toBeInTheDocument())
    expect(removeButtons()).toHaveLength(3)
    expect(nameField()).toHaveValue('Zona')
    expect(showButton()).toBeEnabled()
    expect(address()).toBe(TWO)
    expect(push).not.toHaveBeenCalled()
  })

  it('gives the focus back to the field it came from, also when Escape answers the question', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')

    // A press outside takes the focus off the field before the question opens.
    for (const leave of [() => user.keyboard('{Escape}'), () => user.click(document.body)]) {
      await leave()
      expect(keepEditing()).toHaveFocus()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(question()).not.toBeInTheDocument())
      await waitFor(() => expect(nameField()).toHaveFocus())
    }
    expect(dialog()).toBeInTheDocument()
  })

  it('gives the focus back without a scroll, so a list the reader has scrolled stays where it was', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')
    const focus = vi.spyOn(nameField(), 'focus')

    await user.keyboard('{Escape}')
    await user.click(keepEditing())

    await waitFor(() => expect(nameField()).toHaveFocus())
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
  })

  it('is asked for an emptied list, and not once „Pune-le înapoi" undid it', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    await user.click(inDialog().getByRole('button', { name: 'Șterge tot' }))
    await user.keyboard('{Escape}')
    await user.click(keepEditing())
    await waitFor(() => expect(inDialog().getByRole('button', { name: 'Pune-le înapoi' })).toHaveFocus())

    await user.click(inDialog().getByRole('button', { name: 'Pune-le înapoi' }))
    await user.keyboard('{Escape}')

    expect(question()).not.toBeInTheDocument()
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
  })

  it('is not asked by „Arată grupul"', async () => {
    const { user, address } = await setup(TWO, { history: 'document' })
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')
    await user.click(showButton())

    await waitFor(() => expect(address()).toBe(`${TWO}?name=Zona`))
    expect(question()).not.toBeInTheDocument()
  })
})

describe('„Modifică grupul": Back, Forward and links with the window open', () => {
  const documentAddress = () => `${window.location.pathname}${window.location.search}`
  /** The group's page, three steps into the history and one from its end, with its window open and a name typed. */
  const openChanged = async ({ change = true }: { readonly change?: boolean } = {}) => {
    const page = await setup(THREE, { before: ['/public-institutions', TWO], history: 'document' })
    await editButton()
    await page.follow('/public-institutions')
    await screen.findByText('Clasament')
    await page.go(-1)
    await page.user.click(await editButton())
    if (change) await page.user.type(nameField(), 'Zona')
    return page
  }

  it('closes without a question on Back when nothing changed', async () => {
    const { address, go } = await openChanged({ change: false })
    await go(-1)
    await waitFor(() => expect(address()).toBe(TWO))
    expect(question()).not.toBeInTheDocument()
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
  })

  it.each([
    ['Back', [-1], TWO],
    ['Back pressed twice', [-1, -1], '/public-institutions'],
    ['two steps back at once', [-2], '/public-institutions'],
    ['Forward', [1], '/public-institutions'],
  ])('%s asks: the reader stays where they were, or goes on', async (_case, steps, target) => {
    const { user, address, go } = await openChanged()
    const press = async () => {
      for (const step of steps) {
        const from = documentAddress()
        await go(step)
        await waitFor(() => expect(documentAddress()).not.toBe(from))
      }
      // The browser has moved by the time the question is asked.
      expect(documentAddress()).toBe(target)
      await waitFor(() => expect(question()).toBeInTheDocument())
    }

    await press()
    expect(address()).toBe(THREE)
    await user.click(keepEditing())
    await waitFor(() => expect(question()).not.toBeInTheDocument())
    await waitFor(() => expect(documentAddress()).toBe(THREE))
    expect(address()).toBe(THREE)
    expect(nameField()).toHaveValue('Zona')
    await waitFor(() => expect(nameField()).toHaveFocus())

    // And again: the history is as it was.
    await press()
    await user.click(discard())
    await waitFor(() => expect(address()).toBe(target))
    expect(documentAddress()).toBe(target)
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(question()).not.toBeInTheDocument()
  })

  it('asks between two names of the same group too', async () => {
    const { user, address, go } = await setup(`${TWO}?name=Zona`, { before: TWO, history: 'document' })
    await user.click(await editButton())
    await user.type(nameField(), ' nouă')

    await go(-1)
    await waitFor(() => expect(question()).toBeInTheDocument())
    await user.click(discard())

    await waitFor(() => expect(address()).toBe(TWO))
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    await waitFor(async () => expect(await editButton()).toHaveFocus())
  })

  it('gives the focus to the button of the group Back went to, also when it opens late', async () => {
    const { user, address, go, holdPages } = await openChanged()
    const old = screen.getByRole('button', { name: 'Modifică grupul', hidden: true })
    const openPage = holdPages()
    await go(-1)
    await waitFor(() => expect(question()).toBeInTheDocument())
    await user.click(discard())
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())

    await openPage()

    await waitFor(() => expect(old).not.toBeInTheDocument())
    expect(address()).toBe(TWO)
    await waitFor(async () => expect(await editButton()).toHaveFocus())
  })

  it('a link asks: it is dropped, or followed', async () => {
    const { user, address, follow } = await openChanged()
    await follow('/public-institutions')
    await waitFor(() => expect(question()).toBeInTheDocument())
    await user.click(keepEditing())
    await waitFor(() => expect(question()).not.toBeInTheDocument())
    expect(documentAddress()).toBe(THREE)
    expect(nameField()).toHaveValue('Zona')

    await follow('/public-institutions')
    await waitFor(() => expect(question()).toBeInTheDocument())
    await user.click(discard())
    await waitFor(() => expect(address()).toBe('/public-institutions'))
    expect(dialog()).not.toBeInTheDocument()
  })

  it('one answer settles both the ✕ and a Back pressed after it', async () => {
    const { user, address, go } = await openChanged()
    await user.click(inDialog().getByRole('button', { name: 'Close' }))
    await go(-1)
    await user.click(discard())
    await waitFor(() => expect(address()).toBe(TWO))
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(question()).not.toBeInTheDocument()
  })

  it('a change of the page’s own address, for the same group and name, asks nothing', async () => {
    const { follow, address } = await openChanged()
    await follow(`${THREE}?year=2024`)
    await waitFor(() => expect(address()).toBe(`${THREE}?year=2024`))
    expect(question()).not.toBeInTheDocument()
    expect(nameField()).toHaveValue('Zona')
  })

  it('never asks as the tab is closed', async () => {
    await openChanged()
    const closing = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(closing)
    expect(closing.defaultPrevented).toBe(false)
  })
})

describe('„Modifică grupul": the address', () => {
  it('opens the new group as a step of the history, with every other key kept', async () => {
    const { user, address, push, replace, go } = await setup(`${TWO}?lang=en&year=2024&report_type=DETAILED&transferFilter=no-transfers&map=income`)
    await user.click(await editButton())
    await user.type(field(), 'apahida')
    await user.click(await result())
    await user.type(nameField(), '  Zona   Cluj ')

    await user.click(showButton())

    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    const [path, search] = address().split('?')
    expect(path).toBe(THREE)
    expect(Object.fromEntries(new URLSearchParams(search))).toEqual({
      lang: 'en',
      year: '2024',
      report_type: 'DETAILED',
      transferFilter: 'no-transfers',
      map: 'income',
      name: 'Zona Cluj',
    })
    expect(push).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()

    await go(-1)
    expect(address().split('?')[0]).toBe(TWO)
  })

  it('writes a new name alone on the same group, and an emptied one leaves the address', async () => {
    const { user, address, push } = await setup(`${TWO}?year=2024`)
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')
    await user.click(showButton())
    await waitFor(() => expect(address()).toBe(`${TWO}?year=2024&name=Zona`))
    expect(await screen.findByRole('heading', { level: 1, name: 'Zona' })).toBeInTheDocument()

    await user.click(await editButton())
    await user.clear(nameField())
    await user.click(showButton())
    await waitFor(() => expect(address()).toBe(`${TWO}?year=2024`))
    expect(push).toHaveBeenCalledTimes(2)
  })

  it('never takes a pasted code that is no public institution', async () => {
    const { user, address } = await setup(TWO)
    await user.click(await editButton())
    paste(`4485243, ${UNKNOWN}`)
    expect(await inDialog().findByRole('status')).toHaveTextContent(UNKNOWN)

    await user.click(showButton())

    await waitFor(() => expect(address()).toBe(THREE))
  })

  it('closes when Back shows the same group under another name, and writes nothing', async () => {
    const { user, address, push, replace, go } = await setup(TWO)
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')
    await user.click(showButton())
    await screen.findByRole('heading', { level: 1, name: 'Zona' })
    await user.click(await editButton())
    expect(nameField()).toHaveValue('Zona')

    await go(-1)

    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    await waitFor(async () => expect(await editButton()).toHaveFocus())
    expect(address()).toBe(TWO)
    expect(push).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()

    await user.click(await editButton())
    expect(nameField()).toHaveValue('')
    expect(showButton()).toBeDisabled()
  })

  it('closes when Back shows another group under it, and stays closed on the way forward', async () => {
    const { user, address, go } = await setup(THREE, { before: TWO })
    await user.click(await editButton())

    await go(-1)
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(address()).toBe(TWO)
    await waitFor(async () => expect(await editButton()).toHaveFocus())

    await go(1)
    await editButton()
    expect(address()).toBe(THREE)
    expect(dialog()).not.toBeInTheDocument()
  })
})

describe('„Modifică grupul": a window that is closing', () => {
  // As in the browser: the window stays on the screen for its exit animation, with its buttons. jsdom knows no animations, so the
  // closed window is given the name of one, which Radix waits for.
  beforeEach(() => {
    const read = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = read(element, pseudo)
      if (element.getAttribute('role') !== 'dialog') return style
      return new Proxy(style, {
        get: (target, key) => {
          if (key === 'animationName') return element.getAttribute('data-state') === 'closed' ? 'exit' : 'none'
          const value: unknown = Reflect.get(target, key)
          return typeof value === 'function' ? value.bind(target) : value
        },
      })
    })
  })
  afterEach(() => {
    vi.mocked(window.getComputedStyle).mockRestore()
  })
  const isClosing = () => waitFor(() => expect(dialog()).toHaveAttribute('data-state', 'closed'))

  it('applies nothing after „Renunță"', async () => {
    const { user, address, push } = await setup(TWO)
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')
    await user.click(inDialog().getByRole('button', { name: 'Renunță' }))
    await user.click(discard())
    await isClosing()

    await user.click(showButton())

    expect(push).not.toHaveBeenCalled()
    expect(address()).toBe(TWO)
  })

  it('applies nothing to the group Back went to', async () => {
    const { user, address, push, go } = await setup(THREE, { before: TWO, history: 'document' })
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')
    push.mockClear()
    await go(-1)
    await waitFor(() => expect(question()).toBeInTheDocument())
    await user.click(discard())
    await isClosing()
    await waitFor(() => expect(address()).toBe(TWO))

    await user.click(showButton())

    expect(push).not.toHaveBeenCalled()
    expect(address()).toBe(TWO)
  })

  it('applies a double click once', async () => {
    const { user, address, push, replace } = await setup(TWO)
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')

    await user.dblClick(showButton())

    await waitFor(() => expect(address()).toBe(`${TWO}?name=Zona`))
    expect(push).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
  })
})

it('renders nothing of the page behind while the window opens, changes and closes', async () => {
  const { user } = await setup(TWO)
  const button = await editButton()
  await waitFor(() => expect(sectionRendered).toHaveBeenCalled())
  sectionRendered.mockClear()

  await user.click(button)
  await user.type(nameField(), 'Zona')
  paste('4485243, 4305857')
  await inDialog().findByText('Comuna Apahida')
  await user.click(inDialog().getByRole('button', { name: 'Renunță' }))
  await user.click(discard())
  await waitFor(() => expect(button).toHaveFocus())

  expect(sectionRendered).not.toHaveBeenCalled()
})

describe('„Modifică grupul": the focus after „Arată grupul"', () => {
  const addApahida = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await editButton())
    await user.type(field(), 'apahida')
    await user.click(await result())
    await user.click(showButton())
    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
  }
  /** Only the names of the three-member group wait for the returned function. */
  const holdNames = () => {
    let answer: () => void = () => undefined
    const held = new Promise<void>((resolve) => (answer = resolve))
    graphqlQueryMock.mockImplementation(async (_query: string, { filter }: { readonly filter: { readonly cui: { readonly in: readonly string[] } } }) => {
      if (filter.cui.in.length === 3) await held
      return identityAnswer(filter.cui.in)
    })
    return () => act(async () => answer())
  }

  it('returns to the button when only the name changed', async () => {
    const { user, address } = await setup(TWO)
    const button = await editButton()
    await user.click(button)
    await user.type(nameField(), 'Zona')
    await user.click(showButton())

    await waitFor(() => expect(address()).toBe(`${TWO}?name=Zona`))
    await waitFor(() => expect(button).toHaveFocus())
  })

  it('goes to the new group’s button when its names are already read', async () => {
    const { user, address } = await setup(TWO)
    await addApahida(user)

    await waitFor(async () => expect(await editButton()).toHaveFocus())
    expect(address()).toBe(THREE)
  })

  it('reaches the new group’s button when its names load late', async () => {
    const answerNames = holdNames()
    const { user } = await setup(TWO)
    await addApahida(user)
    await screen.findByRole('status', { name: 'Se încarcă…' })
    expect(screen.queryByRole('button', { name: 'Modifică grupul' })).not.toBeInTheDocument()

    await answerNames()

    expect(await editButton()).toHaveFocus()
  })

  it('moves on to the new group’s button when the page itself opens late', async () => {
    const { user, address, holdPages } = await setup(TWO)
    const old = await editButton()
    const openPage = holdPages()
    await addApahida(user)
    await waitFor(() => expect(old).toHaveFocus())

    await openPage()

    await waitFor(() => expect(old).not.toBeInTheDocument())
    expect(address()).toBe(THREE)
    await waitFor(async () => expect(await editButton()).toHaveFocus())
  })

  it('is not taken from a reader who has moved on', async () => {
    const answerNames = holdNames()
    const { user } = await setup(TWO)
    await addApahida(user)
    await screen.findByRole('status', { name: 'Se încarcă…' })
    const menu = screen.getByRole('button', { name: 'Meniul site-ului' })
    await user.click(menu)

    await answerNames()

    await editButton()
    expect(menu).toHaveFocus()
  })
})

it('has no button while there is no group to change', async () => {
  await setup(`/entities/group/4305857-${UNKNOWN}`)

  await screen.findByText('Un grup are nevoie de cel puțin două instituții publice.')
  expect(screen.queryByRole('button', { name: 'Modifică grupul' })).not.toBeInTheDocument()
})
