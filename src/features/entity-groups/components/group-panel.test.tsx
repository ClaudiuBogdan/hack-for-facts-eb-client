import { createRef, type ComponentProps } from 'react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { render, screen, within } from '@/test/test-utils'
import type { DraftRow } from '../hooks/use-draft-members'
import { GroupPanel } from './group-panel'

// As the source spells them: the panel writes them as a reader does.
const CLUJ: DraftRow = { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', place: { isUat: true, locality: 'MUNICIPIUL CLUJ-NAPOCA', county: 'CLUJ' }, reading: false }
const HOSPITAL: DraftRow = { cui: '4288080', name: 'SPITALUL CLINIC JUDETEAN', place: { isUat: false, locality: 'MUNICIPIUL CLUJ-NAPOCA', county: 'CLUJ' }, reading: false }
const UNREAD: DraftRow = { cui: '4485243', name: null, place: null, reading: true }

const handlers = { onRename: vi.fn(), onRemove: vi.fn(), onClear: vi.fn(), onFill: vi.fn() }

function setup(props: Partial<ComponentProps<typeof GroupPanel>> = {}) {
  const panel = (more: Partial<ComponentProps<typeof GroupPanel>>) => <GroupPanel rows={[]} name="" onPutBack={null} onReadNames={null} {...handlers} {...props} {...more} />
  const { rerender } = render(panel({}))
  return { user: userEvent.setup(), rerender: (more: Partial<ComponentProps<typeof GroupPanel>>) => rerender(panel(more)) }
}

const region = () => screen.getByRole('region', { name: 'Instituțiile din grup' })
const nameField = () => screen.getByRole('textbox', { name: 'Numele grupului (opțional)' })
const places = () => screen.queryAllByRole('button', { name: /^Alege/u }).map((button) => button.textContent)

beforeEach(() => {
  for (const handler of Object.values(handlers)) handler.mockReset()
})

describe('GroupPanel: the name', () => {
  it('is written in place, at most 80 characters', async () => {
    const { user } = setup({ name: 'Zona' })
    expect(within(region()).getByRole('textbox')).toBe(nameField())
    expect(nameField()).toHaveValue('Zona')
    expect(nameField()).toHaveAttribute('maxlength', '80')
    await user.type(nameField(), 'x')
    expect(handlers.onRename).toHaveBeenCalledExactlyOnceWith('Zonax')
  })

  it.each([
    [[], 'Numele grupului (opțional)'],
    [[CLUJ], 'Numele grupului (opțional)'],
    [[CLUJ, HOSPITAL], 'Grup de 2 instituții publice'],
  ])('shows the automatic title in its place from two institutions on (%#)', (rows, placeholder) => {
    setup({ rows })
    expect(nameField()).toHaveAttribute('placeholder', placeholder)
  })
})

describe('GroupPanel: the rows', () => {
  it('are counted in the caption, unless the owner says it elsewhere at some widths', () => {
    const { rerender } = setup({ rows: [CLUJ, HOSPITAL] })
    expect(screen.getByText('2 instituții')).not.toHaveClass('max-md:hidden')
    rerender({ countClassName: 'max-md:hidden' })
    expect(screen.getByText('2 instituții')).toHaveClass('max-md:hidden')
  })

  it('say the name, the place and the code', () => {
    setup({ rows: [CLUJ, HOSPITAL] })
    const [town, hospital] = within(region()).getAllByRole('listitem')
    expect(within(town as HTMLElement).getByText('Municipiul Cluj-Napoca')).toBeInTheDocument()
    expect(within(town as HTMLElement).getByText('Primărie · Jud. Cluj')).toBeInTheDocument()
    expect(within(town as HTMLElement).getByText('4305857')).toBeInTheDocument()
    expect(within(hospital as HTMLElement).getByText('Cluj-Napoca · Jud. Cluj')).toBeInTheDocument()
    expect(region()).toHaveTextContent('2 instituții')
  })

  it('are taken out by their own ✕, which says whose it is; the code stands for a name not read', async () => {
    const { user } = setup({ rows: [CLUJ, UNREAD] })
    await user.click(screen.getByRole('button', { name: 'Scoate CUI 4485243' }))
    expect(handlers.onRemove).toHaveBeenCalledExactlyOnceWith(UNREAD, 1)
    expect(screen.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' })).toBeInTheDocument()
  })

  it('have a ✕ that says the code too when another one has the same name', () => {
    setup({ rows: [CLUJ, { ...CLUJ, cui: '4485243' }, HOSPITAL] })
    expect(screen.getAllByRole('button', { name: /^Scoate/u }).map((button) => button.getAttribute('aria-label'))).toEqual([
      'Scoate Municipiul Cluj-Napoca (CUI 4305857)',
      'Scoate Municipiul Cluj-Napoca (CUI 4485243)',
      'Scoate Spitalul Clinic Judetean',
    ])
  })

  it('come without motion at first; one added later slides in', () => {
    const { rerender } = setup({ rows: [CLUJ] })
    rerender({ rows: [HOSPITAL, CLUJ] })
    const [added, first] = screen.getAllByRole('listitem')
    expect(added?.className).toContain('motion-safe:slide-in-from-left-4')
    expect(first?.className).not.toContain('slide-in')
  })
})

describe('GroupPanel: the places to fill', () => {
  it.each([
    [[], ['Alege prima instituție', 'Alege a doua instituție']],
    [[CLUJ], ['Alege a doua instituție']],
    [[CLUJ, HOSPITAL], []],
  ])('stand for the institutions missing up to two (%#)', (rows, expected) => {
    setup({ rows })
    expect(places()).toEqual(expected)
  })

  it('lead to the search', async () => {
    const { user } = setup({ rows: [CLUJ] })
    await user.click(screen.getByRole('button', { name: 'Alege a doua instituție' }))
    expect(handlers.onFill).toHaveBeenCalledTimes(1)
  })
})

describe('GroupPanel: deleting all', () => {
  it('is offered from two institutions on', async () => {
    const { user, rerender } = setup({ rows: [CLUJ] })
    expect(screen.queryByRole('button', { name: 'Șterge tot' })).not.toBeInTheDocument()
    rerender({ rows: [CLUJ, HOSPITAL] })
    await user.click(screen.getByRole('button', { name: 'Șterge tot' }))
    expect(handlers.onClear).toHaveBeenCalledTimes(1)
  })

  it('says it was done and offers them back while it can, then says what a group needs', async () => {
    const onPutBack = vi.fn()
    const { user, rerender } = setup({ onPutBack })
    expect(region()).toHaveTextContent('Am șters tot.')
    await user.click(screen.getByRole('button', { name: 'Pune-le înapoi' }))
    expect(onPutBack).toHaveBeenCalledTimes(1)

    rerender({ onPutBack: null })
    expect(region()).not.toHaveTextContent('Am șters tot.')
    expect(screen.queryByRole('button', { name: 'Pune-le înapoi' })).not.toBeInTheDocument()
    expect(region()).toHaveTextContent('Un grup are cel puțin două instituții.')
  })
})

describe('GroupPanel: the names that could not be read', () => {
  it('have a line that asks for them again, only then', async () => {
    const onReadNames = vi.fn()
    const { user, rerender } = setup({ rows: [{ ...UNREAD, reading: false }], onReadNames })
    expect(screen.getByRole('status')).toHaveTextContent('Numele nu s-au putut citi.')
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(onReadNames).toHaveBeenCalledTimes(1)
    rerender({ onReadNames: null })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('GroupPanel: what its owner moves the focus with', () => {
  it('gives the region, the ✕ of each row apart from the places to fill, and the button that puts back', () => {
    const regionRef = createRef<HTMLElement>()
    const listRef = createRef<HTMLUListElement>()
    const putBackRef = createRef<HTMLButtonElement>()
    const { rerender } = setup({ rows: [CLUJ], regionRef, listRef, putBackRef, onPutBack: () => undefined })
    expect([...(listRef.current?.querySelectorAll('[data-remove]') ?? [])]).toEqual([screen.getByRole('button', { name: /^Scoate/u })])
    regionRef.current?.focus()
    expect(region()).toHaveFocus()

    rerender({ rows: [] })
    expect(putBackRef.current).toBe(screen.getByRole('button', { name: 'Pune-le înapoi' }))
    expect(region()).toHaveFocus()
  })

  it('moves no focus by itself', async () => {
    const { user } = setup({ rows: [CLUJ, HOSPITAL] })
    const remove = screen.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' })
    await user.click(remove)
    expect(remove).toHaveFocus()
  })
})

describe('GroupPanel: the foot', () => {
  it('is out of the region’s box, or on a phone it could not stay at the bottom of the screen while the group is under it', () => {
    setup({ children: <button type="button">Vezi</button> })
    const box = region().parentElement as HTMLElement
    expect(box).toContainElement(screen.getByRole('button', { name: 'Vezi' }))
    expect(region()).not.toContainElement(screen.getByRole('button', { name: 'Vezi' }))
    expect(box).toHaveClass('max-md:contents')
  })

  it('holds the buttons given, once, and is not drawn without them', () => {
    const { rerender } = setup({ footClassName: 'max-md:sticky', children: <button type="button">Vezi</button> })
    expect(screen.getByRole('button', { name: 'Vezi' }).parentElement).toHaveClass('max-md:sticky')
    rerender({ children: undefined })
    expect(document.querySelector('.max-md\\:sticky')).toBeNull()
  })
})
