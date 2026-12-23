import { useState } from 'react'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { EntitySearchNode } from '@/schemas/entities'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { useDraftMembers } from '../hooks/use-draft-members'
import { createDraft, type GroupDraft } from '../lib/group-draft'
import { GroupEditor } from './group-editor'

const graphqlQueryMock = vi.hoisted(() => vi.fn())
const searchMock = vi.hoisted(() => vi.fn())
/** What the mask is told is a personal code: no valid one is written here, and none is built (repository rule). */
const PERSONAL = '12345678901'
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()), graphqlQuery: graphqlQueryMock }))
vi.mock('../api/group-institution-search', () => ({ searchGroupInstitutions: searchMock }))
vi.mock('@/lib/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }))
vi.mock('@/lib/privacy/cnp', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/privacy/cnp')>()),
  maskValidCnps: (text: string, mask: string) => text.split(PERSONAL).join(mask),
}))

const NAMES: Readonly<Record<string, string>> = { '4305857': 'MUNICIPIUL CLUJ-NAPOCA', '4485243': 'COMUNA APAHIDA', '4485391': 'COMUNA FLORESTI' }
const CLUJ: EntitySearchNode = { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', uat: { name: 'MUNICIPIUL CLUJ-NAPOCA', county_name: 'CLUJ' } }
const APAHIDA: EntitySearchNode = { cui: '4485243', name: 'COMUNA APAHIDA', uat: { name: 'COMUNA APAHIDA', county_name: 'CLUJ' } }
/** Codes with a name in the list, however many: „INSTITUTIA 1000001". */
const isNumbered = (cui: string) => cui.startsWith('1000')
const nameOf = (cui: string) => NAMES[cui] ?? (isNumbered(cui) ? `INSTITUTIA ${cui}` : undefined)
const numbered = (count: number) => Array.from({ length: count }, (_, index) => String(1_000_001 + index))

const changes = vi.fn()
let latest: GroupDraft

function Harness({ initial, layout }: { readonly initial: GroupDraft; readonly layout: 'page' | 'sheet' }) {
  const [draft, setDraft] = useState(initial)
  const members = useDraftMembers(draft)
  latest = draft
  return (
    <GroupEditor
      draft={draft}
      members={members}
      layout={layout}
      onChange={(next) => {
        changes(next)
        setDraft(next)
      }}
    >
      <button type="button">Vezi</button>
    </GroupEditor>
  )
}

async function setup(initial: GroupDraft = createDraft(), layout: 'page' | 'sheet' = 'page') {
  const user = userEvent.setup()
  const rootRoute = createRootRoute({ component: () => <Harness initial={initial} layout={layout} /> })
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ['/'] }) })
  render(<RouterProvider router={router as never} />, { queryClient: createTestQueryClient() })
  return { user, router, field: await screen.findByRole('combobox', { name: 'Caută după nume sau CUI' }) }
}

const list = () => screen.getByRole('region', { name: 'Instituțiile din grup' })
const removeButtons = () => within(list()).queryAllByRole('button', { name: /^Scoate/u })
const putBack = () => screen.getByRole('button', { name: 'Pune-le înapoi' })
const live = () => document.querySelector('[aria-live="polite"]')
const paste = (field: HTMLElement, text: string) => fireEvent.paste(field, { clipboardData: { getData: () => text } })

beforeEach(() => {
  changes.mockReset()
  graphqlQueryMock.mockReset()
  graphqlQueryMock.mockImplementation(async (_query: string, { filter }: { readonly filter: { readonly cui: { readonly in: readonly string[] } } }) => ({
    referencePublicEntities: {
      edges: filter.cui.in.flatMap((cui) => {
        const name = nameOf(cui)
        return name === undefined ? [] : [{ node: { cui, name, territory: { name: 'LOC', countyName: 'CLUJ' } } }]
      }),
    },
  }))
  searchMock.mockReset()
  searchMock.mockResolvedValue([CLUJ, APAHIDA])
})

describe('GroupEditor: the search', () => {
  it('adds the institution picked, empties the field and keeps the focus in it', async () => {
    const { user, field, router } = await setup()

    await user.type(field, 'cluj')
    await user.click(await screen.findByRole('link', { name: /CLUJ-NAPOCA/u }))

    expect(within(list()).getByText('Municipiul Cluj-Napoca')).toBeInTheDocument()
    expect(within(list()).getByText('CUI 4305857 · Cluj')).toBeInTheDocument()
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(live()).toHaveTextContent('Am adăugat Municipiul Cluj-Napoca.')
    // The editor's own search, with the query's signal; the pick opens no page.
    expect(searchMock).toHaveBeenLastCalledWith('cluj', 8, expect.any(AbortSignal))
    expect(router.state.location.pathname).toBe('/')
  })

  it('adds the newest first', async () => {
    const { user, field } = await setup(createDraft({ members: [{ cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', place: { isUat: true, locality: 'MUNICIPIUL CLUJ-NAPOCA', county: 'CLUJ' } }] }))

    await user.type(field, 'apahida')
    await user.click(await screen.findByRole('link', { name: /APAHIDA/u }))

    expect(latest.members.map((member) => member.cui)).toEqual(['4485243', '4305857'])
  })

  it('marks a member in the results and does not add it again', async () => {
    const { user, field } = await setup(createDraft({ members: [{ cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', place: { isUat: true, locality: 'MUNICIPIUL CLUJ-NAPOCA', county: 'CLUJ' } }] }))

    await user.type(field, 'cluj')
    const [member, other] = await screen.findAllByRole('option')
    expect(member).toHaveTextContent('În grup')
    expect(other).not.toHaveTextContent('În grup')
    // A press adds, it opens no page: a plus, and a check mark for a member.
    expect(member?.querySelectorAll('[aria-hidden="true"] > .lucide-check')).toHaveLength(1)
    expect(other?.querySelectorAll('[aria-hidden="true"] > .lucide-plus')).toHaveLength(1)
    expect(document.querySelector('.lucide-external-link')).toBeNull()
    await user.click(within(member as HTMLElement).getByRole('link'))

    expect(changes).not.toHaveBeenCalled()
    expect(live()).toHaveTextContent('Municipiul Cluj-Napoca este deja în grup.')
    expect(field).toHaveFocus()
  })
})

describe('GroupEditor: the names in the results', () => {
  it.each(['page', 'sheet'] as const)('have two lines in the %s: cut to one, on a phone, they look alike', async (layout) => {
    const { user, field } = await setup(createDraft(), layout)

    await user.type(field, 'apahida')

    expect(await screen.findByText('COMUNA APAHIDA')).toHaveClass('line-clamp-2')
  })
})

describe('GroupEditor: the field and the keyboard', () => {
  const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView')
  /** The media queries that match: a narrow screen, a finger. */
  const screenIs = (...matching: readonly RegExp[]) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.split(' and ').every((part) => matching.some((known) => known.test(part))),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
  beforeEach(() => {
    scrolled.mockClear()
  })

  it.each([
    ['a phone’s page', 'page', [/max-width: 767px/u, /pointer: coarse/u], 1],
    ['a phone’s sheet, which has the field at its top', 'sheet', [/max-width: 767px/u, /pointer: coarse/u], 0],
    ['a narrow desktop window', 'page', [/max-width: 767px/u], 0],
    ['a desktop', 'page', [], 0],
  ] as const)('puts the field at the top as it gets the focus only where the keyboard needs the room: %s', async (_case, layout, matching, times) => {
    screenIs(...matching)
    const { user, field } = await setup(createDraft(), layout)

    await user.click(field)

    expect(scrolled).toHaveBeenCalledTimes(times)
  })

  it('moves nothing while the field has the focus: neither a press in it, nor on its ✕, nor on a result', async () => {
    screenIs(/max-width: 767px/u, /pointer: coarse/u)
    const { user, field } = await setup()
    await user.click(field)
    scrolled.mockClear()

    await user.click(field)
    await user.type(field, 'cluj')
    await user.click(await screen.findByRole('button', { name: 'Clear search' }))
    expect(field).toHaveValue('')
    await user.type(field, 'cluj')
    await user.click(await screen.findByRole('link', { name: /CLUJ-NAPOCA/u }))

    expect(field).toHaveFocus()
    expect(scrolled).not.toHaveBeenCalled()
  })
})

describe('GroupEditor: a pasted list', () => {
  it('adds every code, names them, and leaves the field empty', async () => {
    const { field } = await setup()

    paste(field, 'CUI\n4305857\n4485391')

    expect(await screen.findByText('Municipiul Cluj-Napoca')).toBeInTheDocument()
    expect(screen.getByText('Comuna Floresti')).toBeInTheDocument()
    expect(field).toHaveValue('')
    expect(live()).toHaveTextContent('Am adăugat 2 coduri din listă.')
  })

  it('leaves a text that is no list to the field', async () => {
    const { field } = await setup()

    // `false` would say the paste was taken over.
    expect(paste(field, 'Școala 12 Sector 3')).toBe(true)
    expect(changes).not.toHaveBeenCalled()
  })

  it('says under the field too when the list brings nothing new, until the next change, and announces it once', async () => {
    const { user, field } = await setup(createDraft({ cuis: ['4305857', '4485391'] }))
    const hint = screen.getByText('Poți lipi și o listă de CUI-uri.')

    paste(field, '4305857, 4485391')

    expect(hint).toHaveTextContent(/^Lista nu a adus nimic nou în grup\.$/u)
    expect(hint.closest('[aria-live], [role="status"]')).toBeNull()
    expect(live()).toHaveTextContent('Lista nu a adus nimic nou în grup.')

    await user.click(await screen.findByRole('button', { name: 'Scoate Comuna Floresti' }))
    expect(hint).toHaveTextContent(/^Poți lipi și o listă de CUI-uri\.$/u)
  })

  it('keeps its hint under the field when the list brought something, or found the group full', async () => {
    const { field } = await setup(createDraft({ cuis: numbered(99) }))

    paste(field, '1000001, 4305857')
    expect(screen.getByText('Poți lipi și o listă de CUI-uri.')).toBeInTheDocument()
    paste(field, '4485391, 4485243')
    expect(latest.overflow).toBe(2)
    expect(screen.getByText('Poți lipi și o listă de CUI-uri.')).toBeInTheDocument()
  })

  it('names a code that is no public institution, and keeps it out of the next draft', async () => {
    const { user, field } = await setup()

    paste(field, '4305857, 4485391, 999999991')

    expect(await screen.findByRole('status')).toHaveTextContent('1 cod nu este o instituție publică cunoscută și a fost lăsat deoparte: 999999991')
    expect(removeButtons()).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Scoate Comuna Floresti' }))
    expect(latest.members.map((member) => member.cui)).toEqual(['4305857'])
  })

  it('keeps the box of the codes left out as it is while rows are removed, until the next pick', async () => {
    const { user, field } = await setup()
    paste(field, '4305857, 4485391, 1000001, 999999991, 98765432109')
    const box = await screen.findByRole('status')
    const text = '2 coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: 999999991, 98765432109'
    await waitFor(() => expect(box).toHaveTextContent(text))
    // A changed text would be read out again.
    const changed = vi.fn()
    const watcher = new MutationObserver(changed)
    watcher.observe(box, { characterData: true, childList: true, subtree: true })

    await user.click(screen.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' }))
    await user.click(screen.getByRole('button', { name: 'Scoate Comuna Floresti' }))
    // The new list's names are read too: the code left out is not asked for again.
    await waitFor(() => expect(graphqlQueryMock).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ filter: { cui: { in: ['1000001'] } } }), expect.anything()))
    await act(async () => undefined)

    expect(screen.getByRole('status')).toBe(box)
    expect(box).toHaveTextContent(text)
    expect(changed).not.toHaveBeenCalled()
    watcher.disconnect()
    expect(removeButtons()).toHaveLength(1)
    // The address, the count and the action are made of the members alone.
    expect(latest.members.map((member) => member.cui)).toEqual(['1000001'])

    await user.type(field, 'apahida')
    await user.click(await screen.findByRole('link', { name: /APAHIDA/u }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it.each([
    ['another paste', async (field: HTMLElement) => void paste(field, '4485243, 1000002')],
    ['„Golește"', async () => void fireEvent.click(screen.getByRole('button', { name: 'Golește lista' }))],
  ])('drops the box with %s', async (_case, change) => {
    const { user, field } = await setup()
    paste(field, '4305857, 4485391, 1000001, 999999991')
    await screen.findByRole('status')
    await user.click(screen.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' }))
    expect(screen.getByRole('status')).toHaveTextContent('999999991')

    await change(field)

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('keeps the list as it is when only the name changes', async () => {
    const { user, field } = await setup()
    paste(field, '4305857, 4485391, 999999991')
    await screen.findByRole('status')

    await user.type(screen.getByRole('textbox', { name: 'Numele grupului (opțional)' }), 'Zona')

    expect(latest.name).toBe('Zona')
    expect(screen.getByRole('status')).toHaveTextContent('999999991')
  })

  it('never prints a personal code back, and names the other refused numbers', async () => {
    const { field } = await setup()

    paste(field, `4305857, 4485391, ${PERSONAL}, 98765432109`)

    expect(await screen.findByRole('status')).toHaveTextContent('2 coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: •••, 98765432109')
    expect(document.body.innerHTML).not.toContain(PERSONAL)
  })

  it('masks a personal code in what the live region says', async () => {
    searchMock.mockResolvedValue([{ ...CLUJ, name: `PRIMARIA ${PERSONAL}` }])
    const { user, field } = await setup()

    await user.type(field, 'primaria')
    await user.click(await screen.findByRole('link'))

    expect(live()).toHaveTextContent('•••')
    expect(live()?.textContent).not.toContain(PERSONAL)
  })

  it('keeps 100 of a longer list and says how many did not fit', async () => {
    const { field } = await setup()

    paste(field, numbered(103).join('\n'))

    const limit = 'Un grup poate avea cel mult 100 de instituții. Ultimele 3 coduri nu au mai încăput.'
    expect(await screen.findByText(limit)).toBeInTheDocument()
    expect(latest.members).toHaveLength(100)
    expect(live()).toHaveTextContent(`Am adăugat 100 de coduri din listă. ${limit}`)

    // Still what became of that list: it goes with the next addition, not with a removal.
    fireEvent.click(removeButtons()[0] as HTMLElement)
    expect(latest.members).toHaveLength(99)
    expect(screen.getByText(limit)).toBeInTheDocument()
    paste(field, '1000001, 4305857')
    expect(screen.queryByText(limit)).not.toBeInTheDocument()
  })

  it('says the limit, not „nimic nou", for a list pasted into a full group', async () => {
    const { field } = await setup(createDraft({ cuis: numbered(100) }))

    paste(field, '4305857, 4485391')

    expect(live()).toHaveTextContent(/^Un grup poate avea cel mult 100 de instituții\. Ultimele 2 coduri nu au mai încăput\.$/u)
  })
})

describe('GroupEditor: the full group', () => {
  it('adds nothing more at 100, and one line says so', async () => {
    const { user, field } = await setup(createDraft({ cuis: numbered(100) }))
    expect(screen.getByText('Un grup poate avea cel mult 100 de instituții.')).toBeInTheDocument()

    await user.type(field, 'cluj')
    await user.click(await screen.findByRole('link', { name: /CLUJ-NAPOCA/u }))

    expect(changes).not.toHaveBeenCalled()
    expect(live()).toHaveTextContent('Un grup poate avea cel mult 100 de instituții.')
  })
})

describe('GroupEditor: the list', () => {
  it('moves the focus to the next ✕, then to the one before, then to the field', async () => {
    const { user, field } = await setup(createDraft({ cuis: ['4305857', '4485243', '4485391'] }))
    await screen.findByText('Municipiul Cluj-Napoca')

    await user.click(screen.getByRole('button', { name: 'Scoate Comuna Apahida' }))
    expect(screen.getByRole('button', { name: 'Scoate Comuna Floresti' })).toHaveFocus()
    expect(live()).toHaveTextContent('Am scos Comuna Apahida.')
    await user.click(screen.getByRole('button', { name: 'Scoate Comuna Floresti' }))
    expect(screen.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' }))
    expect(field).toHaveFocus()
    expect(screen.getByText('Nicio instituție aleasă încă.')).toBeInTheDocument()
  })

  it('keeps the page still as the focus goes to the next ✕, so the next press in the same place removes the next row', async () => {
    const { user, field } = await setup(createDraft({ cuis: ['4305857', '4485243', '4485391'] }))
    await screen.findByText('Municipiul Cluj-Napoca')
    const next = vi.spyOn(screen.getByRole('button', { name: 'Scoate Comuna Floresti' }), 'focus')
    const before = vi.spyOn(screen.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' }), 'focus')
    const fieldFocus = vi.spyOn(field, 'focus')

    await user.click(screen.getByRole('button', { name: 'Scoate Comuna Apahida' }))
    expect(next).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
    await user.click(screen.getByRole('button', { name: 'Scoate Comuna Floresti' }))
    // Neither the row before the last nor the field takes the place of the row removed, and may be off the screen: the page goes to it.
    expect(before).toHaveBeenCalledExactlyOnceWith()
    expect(fieldFocus).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' }))
    expect(fieldFocus).toHaveBeenCalledExactlyOnceWith()
  })

  it('empties the list with „Golește", and gives the focus to the button that takes it back', async () => {
    const { user } = await setup(createDraft({ cuis: ['4305857', '4485391'], name: 'Zona' }))

    await user.click(screen.getByRole('button', { name: 'Golește lista' }))

    expect(removeButtons()).toHaveLength(0)
    expect(list()).toHaveTextContent('Am golit lista.')
    expect(screen.queryByText('Nicio instituție aleasă încă.')).not.toBeInTheDocument()
    expect(putBack()).toHaveFocus()
    expect(live()).toHaveTextContent('Am golit lista.')
    expect(latest.name).toBe('Zona')
    // One institution has its own ✕: no button to empty a list of one, or none.
    expect(screen.queryByRole('button', { name: 'Golește lista' })).not.toBeInTheDocument()
  })

  it('keeps the codes when their names cannot be read, and asks again', async () => {
    graphqlQueryMock.mockRejectedValueOnce(new Error('down'))
    const { user } = await setup(createDraft({ cuis: ['4305857', '4485391'] }))

    expect(await screen.findByRole('status')).toHaveTextContent('Numele nu s-au putut citi.')
    expect(screen.getByRole('button', { name: 'Scoate CUI 4305857' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }))

    // The button is gone with its line: the focus stays at the list, not on the page.
    expect(screen.getByRole('heading', { name: 'Instituțiile din grup' })).toHaveFocus()
    expect(await screen.findByText('Municipiul Cluj-Napoca')).toBeInTheDocument()
    expect(screen.queryByText('Numele nu s-au putut citi.')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Instituțiile din grup' })).toHaveFocus()
  })
})

describe('GroupEditor: „Pune-le înapoi"', () => {
  const members = [
    { cui: '4485391', name: 'COMUNA FLORESTI', place: { isUat: true, locality: 'FLOREȘTI', county: 'CLUJ' } },
    { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', place: { isUat: true, locality: 'MUNICIPIUL CLUJ-NAPOCA', county: 'CLUJ' } },
    { cui: '4485243', name: 'COMUNA APAHIDA', place: { isUat: true, locality: 'APAHIDA', county: 'CLUJ' } },
  ]
  const clear = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Golește lista' }))

  it.each(['page', 'sheet'] as const)('puts the institutions back as they were, and keeps the newer name (%s)', async (layout) => {
    const { user } = await setup(createDraft({ members, name: 'Zona' }), layout)
    await clear(user)
    await user.type(screen.getByRole('textbox', { name: 'Numele grupului (opțional)' }), ' nouă')

    await user.click(putBack())

    expect(latest).toEqual({ members, name: 'Zona nouă', refused: [], overflow: 0 })
    expect(removeButtons().map((button) => button.getAttribute('aria-label'))).toEqual(['Scoate Comuna Floresti', 'Scoate Municipiul Cluj-Napoca', 'Scoate Comuna Apahida'])
    expect(screen.getByRole('heading', { name: 'Instituțiile din grup' })).toHaveFocus()
    expect(live()).toHaveTextContent('Am pus instituțiile înapoi.')
  })

  it('shows the names of pasted codes again at once', async () => {
    const { user, field } = await setup()
    paste(field, '4305857, 4485391')
    await screen.findByText('Municipiul Cluj-Napoca')
    await clear(user)
    graphqlQueryMock.mockReturnValue(new Promise(() => undefined))

    await user.click(putBack())

    expect(screen.getByText('Municipiul Cluj-Napoca')).toBeInTheDocument()
    expect(screen.getByText('Comuna Floresti')).toBeInTheDocument()
  })

  it('is offered until an institution is added, and not again after it is taken out', async () => {
    const { user, field } = await setup(createDraft({ members }))
    await clear(user)
    await user.type(field, 'apahida')
    await user.click(await screen.findByRole('link', { name: /APAHIDA/u }))

    await user.click(screen.getByRole('button', { name: 'Scoate Comuna Apahida' }))

    expect(screen.getByText('Nicio instituție aleasă încă.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pune-le înapoi' })).not.toBeInTheDocument()
  })

  it('stays after a pasted list with no institution in it, and leaves the focus where it is', async () => {
    const { user, field } = await setup(createDraft({ members }))
    await clear(user)
    await user.click(field)

    paste(field, '999999991, 999999983')
    expect(await screen.findByRole('status')).toHaveTextContent('999999983, 999999991')

    expect(putBack()).not.toHaveFocus()
    expect(field).toHaveFocus()
    await user.click(putBack())
    expect(latest.members).toEqual(members)
  })
})

describe('GroupEditor: the foot and the name', () => {
  it.each([
    [[], 'Alege cel puțin două instituții.', 'Grup de instituții publice'],
    [['4305857'], 'Mai alege o instituție.', 'Grup de instituții publice'],
    [['4305857', '4485391'], null, 'Grup de 2 instituții publice'],
  ])('with the codes %j says „%s" beside the action', async (cuis, reason, placeholder) => {
    await setup(createDraft({ cuis }))

    const foot = screen.getByRole('button', { name: 'Vezi' }).parentElement?.parentElement
    for (const text of ['Alege cel puțin două instituții.', 'Mai alege o instituție.']) {
      if (text === reason) expect(foot).toHaveTextContent(text)
      else expect(foot).not.toHaveTextContent(text)
    }
    expect(screen.getByRole('textbox', { name: 'Numele grupului (opțional)' })).toHaveAttribute('placeholder', placeholder)
  })

  it('leaves the count out of the sheet’s foot on a phone: „Cancel" has its place, and the list’s heading has the count', async () => {
    await setup(createDraft({ cuis: ['4305857'] }), 'sheet')

    const foot = screen.getByRole('button', { name: 'Vezi' }).parentElement?.parentElement as HTMLElement
    expect(within(foot).getByText('1 instituție')).toHaveClass('max-sm:hidden')
    expect(within(foot).getByText('Mai alege o instituție.')).not.toHaveClass('max-sm:hidden')
    expect(within(list()).getByText('1 instituție')).not.toHaveClass('max-md:hidden')
  })

  it('keeps the name as typed, at most 80 characters', async () => {
    const { user } = await setup()
    const name = screen.getByRole('textbox', { name: 'Numele grupului (opțional)' })

    await user.type(name, 'Zona ')
    expect(latest.name).toBe('Zona ')
    await user.type(name, 'x'.repeat(90))
    expect(latest.name).toHaveLength(80)
  })

  it('heads the list one level lower in the sheet, under the sheet’s own title', async () => {
    await setup(createDraft(), 'sheet')
    expect(screen.getByRole('heading', { name: 'Instituțiile din grup', level: 3 })).toBeInTheDocument()
  })

  it('reads no figure and asks for the names once per list', async () => {
    await setup(createDraft({ cuis: ['4305857', '4485391'] }))
    await screen.findByText('Municipiul Cluj-Napoca')
    await act(async () => undefined)
    await waitFor(() => expect(graphqlQueryMock).toHaveBeenCalledTimes(1))
  })
})
