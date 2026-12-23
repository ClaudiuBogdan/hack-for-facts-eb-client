import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider, useLoaderData } from '@tanstack/react-router'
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
/** Called at each render of a section of the page behind the sheet. */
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

const APAHIDA: EntitySearchNode = { cui: '4485243', name: 'COMUNA APAHIDA', uat: { name: 'COMUNA APAHIDA', county_name: 'CLUJ' } }
const NAMES: Readonly<Record<string, string>> = { '4305857': 'MUNICIPIUL CLUJ-NAPOCA', '4485243': 'COMUNA APAHIDA', '4485391': 'COMUNA FLORESTI' }
const UNKNOWN = '999999991'
const TWO = '/entities/group/4305857-4485391'
const THREE = '/entities/group/4305857-4485243-4485391'

const identityAnswer = (cuis: readonly string[]) => ({
  referencePublicEntities: {
    edges: cuis.flatMap((cui) => (NAMES[cui] === undefined ? [] : [{ node: { cui, name: NAMES[cui], territory: { name: 'LOC', countyName: 'CLUJ' } } }])),
  },
})

/** As the app's route: the codes come from the loader, so the page before stays while the next one opens. */
function GroupRoute() {
  const { cuis } = useLoaderData({ strict: false }) as unknown as { readonly cuis: readonly string[] }
  return (
    <>
      <button type="button">Meniul site-ului</button>
      <GroupPage cuis={cuis} tooMany={false} />
    </>
  )
}

/** The group page on its own address, over the app's search codec, with a root that keeps every key, as the app's root does. */
async function setup(address: string, { before = '/public-institutions' }: { readonly before?: string } = {}) {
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
  const history = createMemoryHistory({ initialEntries: [before, address] })
  const router = createRouter({
    routeTree: rootRoute.addChildren([groupRoute, createRoute({ getParentRoute: () => rootRoute, path: '/public-institutions', component: () => <p>Clasament</p> })]),
    history,
    parseSearch: parseAppSearch,
    stringifySearch: stringifyAppSearch,
  })
  const push = vi.spyOn(history, 'push')
  const replace = vi.spyOn(history, 'replace')
  // A press outside lands on the page behind, which Radix keeps from the pointer while the sheet is open.
  const user = userEvent.setup({ pointerEventsCheck: 0 })
  render(<RouterProvider router={router as never} />, { queryClient: createTestQueryClient() })
  return {
    user,
    push,
    replace,
    address: () => router.state.location.href,
    go: (delta: number) => act(async () => history.go(delta)),
    /** The next pages wait until the returned function is called. */
    holdPages: () => {
      let release: () => void = () => undefined
      loading = new Promise<void>((resolve) => (release = resolve))
      return () => act(async () => release())
    },
  }
}

const editButton = () => screen.findByRole('button', { name: 'Modifică grupul' })
const sheet = () => screen.queryByRole('dialog', { name: 'Modifică grupul' })
const inSheet = () => within(screen.getByRole('dialog', { name: 'Modifică grupul' }))
const showButton = () => inSheet().getByRole('button', { name: 'Arată grupul' })
const field = () => inSheet().getByRole('combobox', { name: 'Caută după nume sau CUI' })
const nameField = () => inSheet().getByRole('textbox', { name: 'Numele grupului (opțional)' })
const removeButtons = () => inSheet().queryAllByRole('button', { name: /^Scoate/u })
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

describe('„Modifică grupul": the draft', () => {
  it('starts from the group on the page, named without another read, with „Arată grupul" off', async () => {
    const { user } = await setup(`${TWO}?name=Zona%20Cluj`)

    await user.click(await editButton())

    expect(inSheet().getByText('Municipiul Cluj-Napoca')).toBeInTheDocument()
    expect(inSheet().getByText('CUI 4485391 · Cluj')).toBeInTheDocument()
    expect(nameField()).toHaveValue('Zona Cluj')
    expect(field()).toHaveFocus()
    expect(showButton()).toBeDisabled()
    expect(graphqlQueryMock).toHaveBeenCalledTimes(1)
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
    expect(inSheet().getByText('Mai alege o instituție.')).toBeInTheDocument()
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

  it.each([
    ['„Renunță"', (user: ReturnType<typeof userEvent.setup>) => user.click(inSheet().getByRole('button', { name: 'Renunță' }))],
    ['the ✕', (user: ReturnType<typeof userEvent.setup>) => user.click(inSheet().getByRole('button', { name: 'Închide' }))],
    ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['a press outside', (user: ReturnType<typeof userEvent.setup>) => user.click(document.body)],
  ])('is dropped by %s: the address stays, the focus returns, and the next opening starts again', async (_case, leave) => {
    const { user, address, push, replace } = await setup(`${TWO}?name=Zona`)
    await user.click(await editButton())
    paste('4485243, 4305857')
    await user.type(nameField(), ' nouă')
    expect(removeButtons()).toHaveLength(3)

    await leave(user)

    await waitFor(() => expect(sheet()).not.toBeInTheDocument())
    expect(await editButton()).toHaveFocus()
    expect(address()).toBe(`${TWO}?name=Zona`)
    expect(push).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()

    await user.click(await editButton())
    expect(removeButtons()).toHaveLength(2)
    expect(nameField()).toHaveValue('Zona')
  })

  it('stays when Escape closes the results; the next Escape closes the sheet', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    await user.type(field(), 'apahida')
    await inSheet().findByRole('listbox')

    await user.keyboard('{Escape}')
    expect(sheet()).toBeInTheDocument()
    expect(inSheet().queryByRole('listbox')).not.toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(sheet()).not.toBeInTheDocument())
  })

  it('stays too when the focus had gone from the field to a result', async () => {
    const { user } = await setup(TWO)
    await user.click(await editButton())
    await user.type(field(), 'apahida')
    const result = await inSheet().findByRole('link', { name: /APAHIDA/u })
    result.focus()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(inSheet().queryByRole('listbox')).not.toBeInTheDocument())
    expect(sheet()).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(sheet()).not.toBeInTheDocument())
  })

  it.each([
    ['the search is on its way', () => new Promise(() => undefined), 'Se caută…', false],
    ['the search found nothing', async () => [], /Nicio instituție găsită/u, false],
    // The shared field ignores the first blur after a press in it.
    ['the search is on its way, after a press in the field', () => new Promise(() => undefined), 'Se caută…', true],
    ['the search found nothing, after a press in the field', async () => [], /Nicio instituție găsită/u, true],
  ])('stays when Escape leaves the field while %s; the next Escape closes the sheet', async (_case, answer, text, press) => {
    searchMock.mockImplementation(answer)
    const { user } = await setup(TWO)
    await user.click(await editButton())
    paste('4485243, 4305857')
    if (press) await user.click(field())
    await user.keyboard('apahida')
    await inSheet().findByText(text)

    await user.keyboard('{Escape}')
    await waitFor(() => expect(inSheet().queryByText(text)).not.toBeInTheDocument())
    expect(removeButtons()).toHaveLength(3)
    expect(sheet()).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(sheet()).not.toBeInTheDocument())
  })
})

describe('„Modifică grupul": the address', () => {
  it('opens the new group as a step of the history, with every other key kept', async () => {
    const { user, address, push, replace, go } = await setup(`${TWO}?lang=en&year=2024&report_type=DETAILED&transferFilter=no-transfers&map=income`)
    await user.click(await editButton())
    await user.type(field(), 'apahida')
    await user.click(await inSheet().findByRole('link', { name: /APAHIDA/u }))
    await user.type(nameField(), '  Zona   Cluj ')

    await user.click(showButton())

    await waitFor(() => expect(sheet()).not.toBeInTheDocument())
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
    expect(await inSheet().findByRole('status')).toHaveTextContent(UNKNOWN)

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

    await waitFor(() => expect(sheet()).not.toBeInTheDocument())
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
    await user.type(nameField(), 'Zona')

    await go(-1)
    await waitFor(() => expect(sheet()).not.toBeInTheDocument())
    expect(address()).toBe(TWO)
    await waitFor(async () => expect(await editButton()).toHaveFocus())

    await go(1)
    await editButton()
    expect(address()).toBe(THREE)
    expect(sheet()).not.toBeInTheDocument()
  })
})

describe('„Modifică grupul": a sheet that is closing', () => {
  // As in the browser: the sheet stays on the screen for its exit animation, with its buttons. jsdom knows no animations, so the
  // closed sheet is given the name of one, which Radix waits for.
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
  const isClosing = () => waitFor(() => expect(sheet()).toHaveAttribute('data-state', 'closed'))

  it('applies nothing after „Renunță"', async () => {
    const { user, address, push } = await setup(TWO)
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')
    await user.click(inSheet().getByRole('button', { name: 'Renunță' }))
    await isClosing()

    await user.click(showButton())

    expect(push).not.toHaveBeenCalled()
    expect(address()).toBe(TWO)
  })

  it('applies nothing to the group Back went to', async () => {
    const { user, address, push, go } = await setup(THREE, { before: TWO })
    await user.click(await editButton())
    await user.type(nameField(), 'Zona')
    await go(-1)
    await isClosing()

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

it('renders nothing of the page behind while the sheet opens, changes and closes', async () => {
  const { user } = await setup(TWO)
  const button = await editButton()
  await waitFor(() => expect(sectionRendered).toHaveBeenCalled())
  sectionRendered.mockClear()

  await user.click(button)
  await user.type(nameField(), 'Zona')
  paste('4485243, 4305857')
  await inSheet().findByText('Comuna Apahida')
  await user.click(inSheet().getByRole('button', { name: 'Renunță' }))
  await waitFor(() => expect(button).toHaveFocus())

  expect(sectionRendered).not.toHaveBeenCalled()
})

describe('„Modifică grupul": the focus after „Arată grupul"', () => {
  const addApahida = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await editButton())
    await user.type(field(), 'apahida')
    await user.click(await inSheet().findByRole('link', { name: /APAHIDA/u }))
    await user.click(showButton())
    await waitFor(() => expect(sheet()).not.toBeInTheDocument())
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
