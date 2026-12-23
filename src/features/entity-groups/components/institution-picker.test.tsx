import { useRef, useState, type ComponentProps } from 'react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { EntitySearchNode } from '@/schemas/entities'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { InstitutionPicker } from './institution-picker'

const searchMock = vi.hoisted(() => vi.fn())
const captureMock = vi.hoisted(() => vi.fn())
vi.mock('../api/group-institution-search', () => ({ searchGroupInstitutions: searchMock }))
vi.mock('@/lib/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }))
/** What the mask is told is a personal code: no valid one is written here (repository rule). */
const PERSONAL = '12345678901'
vi.mock('@/lib/privacy/cnp', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/privacy/cnp')>()),
  maskValidCnps: (text: string, mask: string) => text.split(PERSONAL).join(mask),
}))
vi.mock('@/lib/analytics', async (importOriginal) => {
  const { Analytics } = await importOriginal<typeof import('@/lib/analytics')>()
  return { Analytics: { EVENTS: Analytics.EVENTS, capture: captureMock } }
})

const CLUJ: EntitySearchNode = { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', is_uat: true, uat: { name: 'MUNICIPIUL CLUJ-NAPOCA', county_name: 'CLUJ' } }
const HOSPITAL: EntitySearchNode = { cui: '4288080', name: 'SPITALUL CLINIC JUDETEAN CLUJ', is_uat: false, uat: { name: 'MUNICIPIUL CLUJ-NAPOCA', county_name: 'CLUJ' } }

const onAdd = vi.fn()
const onRemove = vi.fn()
const onPasteText = vi.fn()
const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView')

type HarnessProps = Partial<ComponentProps<typeof InstitutionPicker>> & { readonly initial?: readonly string[] }

function Harness({ initial = [], ...props }: HarnessProps) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(initial))
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <InstitutionPicker
      chosen={chosen}
      inputRef={inputRef}
      onAdd={(entity) => {
        onAdd(entity)
        setChosen(new Set([...chosen, entity.cui]))
      }}
      onRemove={(entity) => {
        onRemove(entity)
        setChosen(new Set([...chosen].filter((cui) => cui !== entity.cui)))
      }}
      onPasteText={onPasteText}
      {...props}
    />
  )
}

function setup(props: HarnessProps = {}) {
  const user = userEvent.setup()
  render(<Harness {...props} />, { queryClient: createTestQueryClient() })
  return { user, field: screen.getByRole<HTMLInputElement>('combobox', { name: 'Caută după nume sau CUI' }) }
}

/** The rows of the text now in the field: until its answer is in, the rows shown are an older text's. */
async function search(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, text: string) {
  await user.type(field, text)
  return screen.findAllByRole('option')
}

const calls = () => onAdd.mock.calls.length + onRemove.mock.calls.length
/** The ring only a keyboard's focus draws. */
const hasRing = (field: HTMLElement) => field.parentElement?.classList.contains('outline-ring')

beforeEach(() => {
  for (const mock of [onAdd, onRemove, onPasteText, scrolled, captureMock, searchMock]) mock.mockReset()
  searchMock.mockResolvedValue([CLUJ, HOSPITAL])
})

describe('InstitutionPicker: the search', () => {
  it('asks from three characters on, with the query’s signal, and says how many are missing', async () => {
    const { user, field } = setup()

    await user.type(field, 'c')
    expect(await screen.findByText('Încă 2 caractere pentru a căuta.')).toBeInTheDocument()
    await user.type(field, 'l')
    expect(await screen.findByText('Încă un caracter pentru a căuta.')).toBeInTheDocument()
    expect(searchMock).not.toHaveBeenCalled()

    await search(user, field, 'u')
    expect(searchMock).toHaveBeenCalledExactlyOnceWith('clu', 8, expect.any(AbortSignal))
  })

  it('names each result in two lines at most, with its place and code, and marks the letters found', async () => {
    const { user, field } = setup()
    const [town, hospital] = await search(user, field, 'cluj')

    const name = within(town as HTMLElement).getByText((_text, element) => element?.textContent === 'Municipiul Cluj-Napoca')
    expect(name).toHaveClass('line-clamp-2')
    expect(name.querySelector('mark')).toHaveTextContent(/^Cluj$/u)
    expect(town).toHaveTextContent('Primărie · Jud. Cluj')
    expect(town).toHaveTextContent('4305857')
    expect(hospital).toHaveTextContent('Cluj-Napoca · Jud. Cluj')
  })

  it('says when the search failed', async () => {
    searchMock.mockRejectedValue(new Error('down'))
    const { user, field } = setup()
    await user.type(field, 'cluj')
    // Drawn in the list; the live region says it too.
    expect(await screen.findByText('Căutarea nu a răspuns.', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('Încearcă din nou într-un moment.')).toBeInTheDocument()
  })

  it('says when nothing was found', async () => {
    searchMock.mockResolvedValue([])
    const { user, field } = setup()
    await user.type(field, 'qwerty')
    const text = await screen.findByText(/^Niciun rezultat pentru/u)
    expect(text).toHaveTextContent('Niciun rezultat pentru qwerty. Încearcă numele complet sau CUI-ul.')
  })

  it('never prints a personal code back when nothing was found for it', async () => {
    // Pasted alone it is no list, so it goes into the field.
    searchMock.mockResolvedValue([])
    const { user, field } = setup()
    await user.click(field)
    await user.paste(PERSONAL)
    expect(await screen.findByText(/^Niciun rezultat pentru/u)).toHaveTextContent('Niciun rezultat pentru •••. Încearcă')
    expect(document.body.textContent).not.toContain(PERSONAL)
  })
})

describe('InstitutionPicker: choosing', () => {
  it('has a plus on a result that can be added and a check mark on one in the group', async () => {
    const { user, field } = setup({ initial: ['4305857'] })
    const [town, hospital] = await search(user, field, 'cluj')
    expect(town?.querySelectorAll('.lucide-check')).toHaveLength(1)
    expect(town?.querySelector('.lucide-plus')).toBeNull()
    expect(hospital?.querySelectorAll('.lucide-plus')).toHaveLength(1)
    expect(hospital?.querySelector('.lucide-check')).toBeNull()
  })

  it('adds the result pressed once, keeps the list, and leaves the text selected for the next name', async () => {
    const { user, field } = setup()
    const [town] = await search(user, field, 'cluj')
    expect(town).toHaveAttribute('aria-selected', 'false')

    await user.click(town as HTMLElement)

    expect(onAdd).toHaveBeenCalledExactlyOnceWith(CLUJ)
    expect(onRemove).not.toHaveBeenCalled()
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'false')
    expect(field).toHaveFocus()
    expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(['cluj', 0, 4])
    await user.type(field, 'flo', { skipClick: true, initialSelectionStart: 0, initialSelectionEnd: 4 })
    expect(field).toHaveValue('flo')
  })

  it('takes out a chosen one pressed', async () => {
    const { user, field } = setup({ initial: ['4305857', '4485243'] })
    const [town] = await search(user, field, 'cluj')

    await user.click(town as HTMLElement)

    expect(onRemove).toHaveBeenCalledExactlyOnceWith(CLUJ)
    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.getAllByRole('option')).toHaveLength(2)
  })

  it('adds the first result with Enter, never takes it out, and keeps the list', async () => {
    const { user, field } = setup()
    await search(user, field, 'cluj')

    await user.keyboard('{Enter}')
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(CLUJ)
    await user.keyboard('{Enter}')

    expect(calls()).toBe(1)
    expect(field).toHaveAttribute('aria-expanded', 'true')
    expect(field).toHaveValue('cluj')
  })

  it('adds the row the arrows are on with Enter', async () => {
    const { user, field } = setup()
    await search(user, field, 'cluj')
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(HOSPITAL)
    expect(field).toHaveAttribute('aria-expanded', 'true')
  })

  it('does nothing while the rows shown are an older text’s', async () => {
    const { user, field } = setup({ initial: ['4288080'] })
    await search(user, field, 'cluj')
    searchMock.mockReturnValue(new Promise(() => undefined))
    await user.type(field, 'a')
    const [town, hospital] = screen.getAllByRole('option')

    await user.keyboard('{Enter}')
    await user.click(town as HTMLElement)
    await user.click(hospital as HTMLElement)
    await user.keyboard('{Enter}')

    expect(calls()).toBe(0)
    expect(field).toHaveAttribute('aria-expanded', 'true')
  })

  it('takes no Enter that ends a letter being composed', async () => {
    const { user, field } = setup()
    await search(user, field, 'cluj')
    fireEvent.keyDown(field, { key: 'Enter', keyCode: 229 })
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true })
    expect(calls()).toBe(0)
  })
})

describe('InstitutionPicker: the keyboard', () => {
  it('goes up from the first row to the field, and no further', async () => {
    const { user, field } = setup()
    const [town] = await search(user, field, 'cluj')
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(field).toHaveAttribute('aria-activedescendant', town?.id))

    await user.keyboard('{ArrowUp}')
    await waitFor(() => expect(field).not.toHaveAttribute('aria-activedescendant'))
    await user.keyboard('{ArrowUp}')
    await act(async () => undefined)

    expect(field).not.toHaveAttribute('aria-activedescendant')
  })

  it('closes the list with Escape, empties the text with the next, and takes nobody out of the group', async () => {
    // The first chosen one is among the results: Base UI's own Escape in a closed field empties the whole choice.
    const { user, field } = setup({ initial: ['4305857', '4288080'] })
    await search(user, field, 'cluj')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
    expect(field).toHaveValue('cluj')
    await user.keyboard('{Escape}')

    expect(field).toHaveValue('')
    expect(calls()).toBe(0)
  })

  it('opens the list again with Enter after Escape', async () => {
    const { user, field } = setup()
    await search(user, field, 'cluj')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(field).toHaveAttribute('aria-expanded', 'false'))
    await user.keyboard('{Enter}')
    expect(field).toHaveAttribute('aria-expanded', 'true')
    expect(calls()).toBe(0)
  })

  describe.each([
    ['Enter', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Enter}')],
    ['a press in the field', (user: ReturnType<typeof userEvent.setup>, field: HTMLElement) => user.click(field)],
    // The search trims it: the results are the same.
    ['a space', (user: ReturnType<typeof userEvent.setup>) => user.keyboard(' ')],
  ])('after the list is closed and opened again by %s', (_way, reopen) => {
    it.each([
      ['the first result', '4305857', []],
      ['the second result', '4288080', [CLUJ]],
    ])('takes nobody out with Enter when %s is in the group', async (_which, member, added) => {
      const { user, field } = setup({ initial: [member] })
      await search(user, field, 'cluj')
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
      await reopen(user, field)
      await screen.findAllByRole('option')
      await act(async () => undefined)

      await user.keyboard('{Enter}')

      expect(onRemove).not.toHaveBeenCalled()
      expect(field).not.toHaveAttribute('aria-activedescendant')
      expect(onAdd.mock.calls).toEqual(added.map((entity) => [entity]))
      // What is chosen still says so, and a press still takes it out.
      const row = screen.getAllByRole('option').find((option) => option.textContent?.includes(member)) as HTMLElement
      expect(row).toHaveAttribute('aria-selected', 'true')
      await user.click(row)
      expect(onRemove).toHaveBeenCalledTimes(1)
    })
  })

  // A list that goes while the focus is leaving the field makes the window around it take the focus.
  it.each([{ shiftKey: false }, { shiftKey: true }])('closes the list at the press of Tab, before the focus moves, and keeps the text (%j)', async (keys) => {
    const { user, field } = setup()
    await search(user, field, 'cluj')
    // `true`: the browser still moves the focus.
    expect(fireEvent.keyDown(field, { key: 'Tab', ...keys })).toBe(true)
    expect(field).toHaveFocus()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(field).toHaveValue('cluj')
    expect(calls()).toBe(0)
  })

  it('takes nobody out with Backspace in the empty field', async () => {
    const { user, field } = setup({ initial: ['4305857', '4288080'] })
    await search(user, field, 'clu')
    await user.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}')
    expect(field).toHaveValue('')
    expect(calls()).toBe(0)
  })
})

describe('InstitutionPicker: a paste', () => {
  it('leaves the field as it was when the text was taken over as a list', async () => {
    onPasteText.mockReturnValue(true)
    const { user, field } = setup()
    await user.click(field)
    await user.paste('4305857, 4485391')
    expect(onPasteText).toHaveBeenCalledExactlyOnceWith('4305857, 4485391')
    expect(field).toHaveValue('')
  })

  it('goes into the field when it was no list', async () => {
    onPasteText.mockReturnValue(false)
    const { user, field } = setup()
    await user.click(field)
    await user.paste('cluj')
    expect(field).toHaveValue('cluj')
    expect(await screen.findAllByRole('option')).toHaveLength(2)
  })
})

describe('InstitutionPicker: the focus', () => {
  it('goes to the top as it gets the focus, and never while it has it: not on a press in it, on its ✕, on a result', async () => {
    const { user, field } = setup({ scrollToTopOnFocus: true })
    await user.click(field)
    expect(scrolled).toHaveBeenCalledExactlyOnceWith({ behavior: 'smooth', block: 'start' })

    await user.click(field)
    await search(user, field, 'cluj')
    // Under an open list Base UI hides the rest of the page from assistive tech, as on the landing.
    await user.click(screen.getByRole('button', { name: 'Șterge căutarea', hidden: true }))
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
    expect(hasRing(field)).toBe(false)
    const [town] = await search(user, field, 'cluj')
    await user.click(town as HTMLElement)

    expect(field).toHaveFocus()
    expect(scrolled).toHaveBeenCalledTimes(1)
  })

  it('moves nothing unless asked to', async () => {
    const { user, field } = setup()
    await user.click(field)
    expect(scrolled).not.toHaveBeenCalled()
  })

  it('draws the ring for Tab after a press that ended outside the field', async () => {
    const { user, field } = setup()
    await user.click(field)
    await user.pointer([{ keys: '[MouseLeft>]', target: field }, { target: document.body }, { keys: '[/MouseLeft]', target: document.body }])
    await user.tab()
    expect(field).not.toHaveFocus()
    await user.tab({ shift: true })
    expect(field).toHaveFocus()
    expect(hasRing(field)).toBe(true)
  })

  it('takes the focus at mount when asked, without the keyboard’s ring', () => {
    const { field } = setup({ autoFocus: true })
    expect(field).toHaveFocus()
    expect(hasRing(field)).toBe(false)
  })

  // A finger is lifted before the field gets the focus, a mouse button after it.
  it.each(['[MouseLeft]', '[TouchA]'])('draws the ring for Tab, not for a press (%s)', async (keys) => {
    const { user, field } = setup()
    expect(field).not.toHaveFocus()
    await user.pointer({ keys, target: field })
    expect(field).toHaveFocus()
    expect(hasRing(field)).toBe(false)
    await user.tab()
    await user.tab({ shift: true })
    expect(field).toHaveFocus()
    expect(hasRing(field)).toBe(true)
  })
})

describe('InstitutionPicker: what a screen reader is told', () => {
  const said = () => document.querySelector('[aria-live="polite"]')

  it('hears the search and the number of results while the list is open', async () => {
    let answer: (found: readonly EntitySearchNode[]) => void = () => undefined
    searchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { user, field } = setup()
    expect(said()).toBeEmptyDOMElement()
    await user.type(field, 'cl')
    expect(said()).toBeEmptyDOMElement()
    await user.type(field, 'u')
    expect(said()).toHaveTextContent(/^Se caută\.$/u)
    await act(async () => answer([CLUJ, HOSPITAL]))
    await waitFor(() => expect(said()).toHaveTextContent(/^2 rezultate\.$/u))
    // The choice is the editor's to announce.
    await user.click(screen.getAllByRole('option')[0] as HTMLElement)
    expect(said()).toHaveTextContent(/^2 rezultate\.$/u)
    await user.keyboard('{Escape}')
    expect(said()).toBeEmptyDOMElement()
  })

  it.each([
    ['nothing was found', () => searchMock.mockResolvedValue([]), 'Niciun rezultat.'],
    ['the search failed', () => searchMock.mockRejectedValue(new Error('down')), 'Căutarea nu a răspuns.'],
  ])('hears that %s', async (_case, answer, text) => {
    answer()
    const { user, field } = setup()
    await user.type(field, 'cluj')
    await waitFor(() => expect(said()?.textContent).toBe(text))
  })
})

describe('InstitutionPicker: the foot of the list', () => {
  it.each([
    [undefined, 'lg:hidden'],
    ['lg', 'lg:hidden'],
    ['md', 'md:hidden'],
  ] as const)('with the group beside the search from %s, goes from there (%s)', async (groupBesideFrom, hidden) => {
    const { user, field } = setup({ groupBesideFrom, initial: ['1', '2', '3'] })
    await search(user, field, 'cluj')
    expect(screen.getByText('3 instituții în grup').parentElement).toHaveClass(hidden)
  })

  it('says how many are in the group, and leaves the search with „Gata"', async () => {
    const { user, field } = setup()
    const [town] = await search(user, field, 'cluj')
    expect(screen.getByText('Nicio instituție în grup')).toBeInTheDocument()
    await user.click(town as HTMLElement)
    expect(screen.getByText('1 instituție în grup')).toBeInTheDocument()

    await user.click(screen.getByText('Gata'))

    expect(field).toHaveAttribute('aria-expanded', 'false')
    expect(field).not.toHaveFocus()
    expect(field).toHaveValue('cluj')
  })
})

describe('InstitutionPicker: what is measured', () => {
  it('sends each answered search once, and each addition without a code', async () => {
    const { user, field } = setup()
    const [town] = await search(user, field, 'clu')
    expect(captureMock.mock.calls).toEqual([['entity_search_performed', { query_len: 3, results_count: 2, has_results: true }]])

    await user.click(town as HTMLElement)
    expect(captureMock).toHaveBeenCalledTimes(2)
    expect(captureMock).toHaveBeenLastCalledWith('entity_search_selected')
    // Taken out: nothing was selected.
    await user.click(screen.getAllByRole('option')[0] as HTMLElement)
    expect(onRemove).toHaveBeenCalledTimes(1)
    expect(captureMock).toHaveBeenCalledTimes(2)
  })

  it('counts an empty answer, not a failed one', async () => {
    searchMock.mockResolvedValue([])
    const { user, field } = setup()
    await user.type(field, 'qwe')
    await screen.findByText(/^Niciun rezultat pentru/u)
    expect(captureMock.mock.calls).toEqual([['entity_search_performed', { query_len: 3, results_count: 0, has_results: false }]])
    captureMock.mockClear()

    searchMock.mockRejectedValue(new Error('down'))
    await user.type(field, 'r')
    await screen.findByText('Căutarea nu a răspuns.', { selector: 'span' })
    expect(captureMock).not.toHaveBeenCalled()
  })
})
