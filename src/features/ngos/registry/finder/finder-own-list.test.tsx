import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@lingui/core'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { NgoFinderPage } from './finder-page'
import { readOwnList, relationsOf, saveOwnList, type OwnList } from './own-list/own-list'
import { finderPage, finderRow } from './test/fixtures'

/** The finder with the user's own list: chosen from a file, kept in this browser, sent with each question. */

const api = vi.hoisted(() => ({ fetchFinderPage: vi.fn(), fetchFinderCsv: vi.fn(), checkCodes: vi.fn() }))
vi.mock('./finder-api', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }))
vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com', isNgoFinderAvailable: () => true, env: {} }))
const account = vi.hoisted(() => ({ id: 'user-1' }))
vi.mock('@/lib/auth', () => ({ useOptionalAuth: () => ({ isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: account.id }, signOut: async () => {} }) }))
vi.mock('@/features/statistics/lib/format', () => ({ activeNumberLocale: () => 'ro-RO' }))
vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: () => ({ data: undefined, isError: false, refetch: vi.fn() }) }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  useHydrated: () => true,
  useNavigate: () => navigate,
  Link: ({ children, to, className }: { readonly children: ReactNode; readonly to: string; readonly className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

i18n.load('ro', {})
i18n.activate('ro')

// Codes of public bodies, which pass the check digit.
const [CLUJ, FLORESTI, BUCURESTI] = ['4305857', '4485391', '4267117'] as const
const LIST: OwnList = {
  id: 'list-1',
  edition: finderPage([]).snapshot.id,
  groups: [
    { id: 'lmem', label: 'Membru', codes: [CLUJ] },
    { id: 'lpar', label: 'Partener', codes: [FLORESTI] },
  ],
}
const counts = { ...finderPage([]).counts!, relation: [{ value: 'group_1', count: 45 }, { value: 'group_2', count: 1200 }, { value: 'none', count: 3000 }] }

const show = (search: Record<string, unknown> = {}) => render(<NgoFinderPage search={search} />, { queryClient: createTestQueryClient() })
const addressAfter = (previous: Record<string, unknown>) => navigate.mock.lastCall![0].search(previous)
const asked = () => api.fetchFinderPage.mock.lastCall?.[0]

async function openPanel(): Promise<HTMLElement> {
  await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
  fireEvent.click(screen.getByRole('button', { name: /^Filtre/ }))
  return screen.findByRole('dialog', { name: 'Filtre' })
}

/** Chooses a file in the panel; the dialog it opens. */
async function choose(text: string): Promise<HTMLElement> {
  const panel = await openPanel()
  fireEvent.change(within(panel).getByLabelText('Fișierul CSV cu lista'), { target: { files: [new File([text], 'membri.csv')] } })
  return screen.findByRole('dialog', { name: 'Lista mea' })
}

beforeEach(() => {
  localStorage.clear()
  account.id = 'user-1'
  for (const mock of [navigate, api.fetchFinderPage, api.fetchFinderCsv, api.checkCodes]) mock.mockReset()
  api.fetchFinderPage.mockResolvedValue(finderPage([finderRow({ relation: 'group_1' })], { counts, withoutCodeCount: 2900 }))
  Element.prototype.scrollIntoView = vi.fn()
})

describe('choosing the list', () => {
  const FILE = `Nume,Telefon,CIF,Relație\nPersoana Exemplu,0700 000 000,RO ${CLUJ},Membru\nAlta,,${FLORESTI},Partener\nA treia,,12,Membru\nA patra,,${BUCURESTI},Membru\n`

  it('sends the codes alone, and keeps only those the register knows', async () => {
    api.checkCodes.mockResolvedValue(new Set([1]))
    show()
    const dialog = await choose(FILE)
    expect(within(dialog).getByLabelText('Coloana cu CIF-uri')).toHaveDisplayValue('CIF')
    expect(within(dialog).getByLabelText('Coloana cu etichete')).toHaveDisplayValue('Relație')
    expect(dialog).toHaveTextContent('Membru: 2 CIF-uri')
    expect(dialog).toHaveTextContent('Rânduri fără un CIF valid, care nu se trimit: 4.')
    expect(api.checkCodes).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Folosește lista' }))
    expect(await within(dialog).findByText(`rândul 5: ${BUCURESTI}`)).toBeInTheDocument()
    expect(dialog).toHaveTextContent('Am găsit în registru 2 din 3 CIF-uri.')
    expect(api.checkCodes.mock.calls.map(([codes]) => codes)).toEqual([[CLUJ, BUCURESTI, FLORESTI]])
    const kept = readOwnList('user-1')
    expect(kept?.groups.map(({ label, codes }) => ({ label, codes }))).toEqual([{ label: 'Membru', codes: [CLUJ] }, { label: 'Partener', codes: [FLORESTI] }])
    // Nothing else of the file is kept: no name, no telephone, no code the register does not know.
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Persoana|0700|4267117/u)
    await waitFor(() => expect(asked()).toEqual({ filter: {}, includeNeighbours: false, ownList: [[CLUJ], [FLORESTI]] }))
  })

  it('sends nothing before a column is chosen, and says why a list cannot be used', async () => {
    show()
    const dialog = await choose(`Nume,Telefon\nUnu,${CLUJ}\nDoi,${FLORESTI}\n`)
    const use = within(dialog).getByRole('button', { name: 'Folosește lista' })
    expect(use).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Coloana cu CIF-uri'), { target: { value: '0' } })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Coloana aleasă nu are niciun CIF valid.')
    expect(use).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Coloana cu CIF-uri'), { target: { value: '1' } })
    expect(use).toBeEnabled()
    expect(api.checkCodes).not.toHaveBeenCalled()
  })

  it('forgets a lookup the user closed, whatever it answers later', async () => {
    saveOwnList('user-1', LIST)
    let answer: (unknown: ReadonlySet<number>) => void = () => {}
    api.checkCodes.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    show()
    const dialog = await choose(`CIF\n${BUCURESTI}\n`)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Folosește lista' }))
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Lista mea' })).toBeNull())
    // The focus is back on the way to another file, not lost to the page.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Alege alt fișier' })).toHaveFocus())
    expect(api.checkCodes.mock.lastCall?.[1].aborted).toBe(true)
    await act(async () => answer(new Set()))
    expect(readOwnList('user-1')).toEqual(LIST)
  })

  it('keeps no list the register knows nothing of, and the one before stays', async () => {
    saveOwnList('user-1', LIST)
    api.checkCodes.mockResolvedValue(new Set([0]))
    show()
    const dialog = await choose(`CIF\n${BUCURESTI}\n`)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Folosește lista' }))
    expect(await within(dialog).findByText('Niciun CIF din fișier nu e în registru, deci lista nu a fost păstrată.')).toBeInTheDocument()
    expect(readOwnList('user-1')).toEqual(LIST)
  })

  it('„not on it” ends with the list: the next one, even with the same label, does not answer an older link', async () => {
    const [none] = relationsOf(LIST).filter(({ word }) => word === 'none')
    saveOwnList('user-1', { ...LIST, id: 'list-2' })
    show({ relation: none!.id })
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    expect(asked()).toEqual({ filter: {}, includeNeighbours: false, ownList: [[CLUJ], [FLORESTI]] })
    fireEvent.click(screen.getByRole('button', { name: '1 atenționare' }))
    expect(await screen.findByText('Unele filtre din acest link nu au fost aplicate.')).toBeInTheDocument()
  })

  it('a label that stays keeps its id, so the filter in the address still works', async () => {
    saveOwnList('user-1', LIST)
    api.checkCodes.mockResolvedValue(new Set())
    show({ relation: 'lmem,lpar', page: 3 })
    const dialog = await choose(`CIF,Relație\n${BUCURESTI},Membru\n`)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Folosește lista' }))
    await within(dialog).findByText('Am găsit în registru 1 din 1 CIF.')
    expect(readOwnList('user-1')?.groups.map(({ id }) => id)).toEqual(['lmem'])
    // Another list, another question: the first page, without the label that is gone.
    expect(addressAfter({ relation: 'lmem,lpar', page: 3 })).toEqual({ relation: 'lmem' })
  })

  it.each([
    ['the check cannot be made', new Error('offline'), 'CIF-urile nu au putut fi căutate în registru. Încearcă din nou.'],
    ['the API refuses the visitor', new GraphQLRequestError('Requires a permission.', { graphQLErrors: [{ message: 'Requires a permission.', extensions: { code: 'FORBIDDEN' } }] }), 'CIF-urile nu au putut fi căutate în registru. Încearcă din nou.'],
  ])('says so when %s', async (_case, error, text) => {
    api.checkCodes.mockRejectedValue(error)
    show()
    const dialog = await choose(`CIF\n${CLUJ}\n`)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Folosește lista' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(text)
    expect(readOwnList('user-1')).toBeNull()
  })
})

describe('using the list', () => {
  beforeEach(() => void saveOwnList('user-1', LIST))

  it('marks the rows on it, counts them by label, and says how many it cannot know', async () => {
    show()
    const row = (await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })).closest('tr')!
    expect(row).toHaveTextContent('Membru · Asociație')
    const answer = screen.getByRole('region', { name: 'Răspunsul' })
    expect(answer).toHaveTextContent('Din lista mea: Membru 45, Partener 1.200.')
    expect(answer).toHaveTextContent('2.900 de organizații de aici nu au încă un CIF legat, deci nu știm dacă sunt în listă.')
  })

  it('filters by its labels, which stay out of the address', async () => {
    show({ relation: 'lmem' })
    const panel = await openPanel()
    expect(asked().filter).toEqual({ relation: { in: ['group_1'] } })
    expect(screen.getByRole('heading', { level: 1, hidden: true })).toHaveTextContent('din lista mea („Membru”)')
    expect(within(panel).getByRole('button', { name: /^Membru/, pressed: true })).toHaveTextContent('45')
    fireEvent.click(within(panel).getByRole('button', { name: /^Fără legătură/ }))
    expect(addressAfter({ relation: 'lmem' })).toEqual({ relation: 'lmem,list-1-none' })
    fireEvent.click(within(panel).getByRole('button', { name: /^Membru/ }))
    expect(addressAfter({ relation: 'lmem' })).toEqual({})
  })

  it('goes with the file, its labels too', async () => {
    api.fetchFinderCsv.mockRejectedValue(new Error('offline'))
    show({ relation: 'list-1-none' })
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    fireEvent.click(screen.getByRole('button', { name: 'Exportă CSV' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Descarcă' }))
    await waitFor(() =>
      expect(api.fetchFinderCsv).toHaveBeenCalledWith(
        { filter: { relation: { in: ['none'] } }, includeNeighbours: false, ownList: [[CLUJ], [FLORESTI]] },
        { includeNotes: false, ownListLabels: ['Membru', 'Partener'] },
      ),
    )
  })

  it('is deleted with one button, from the browser and from the question', async () => {
    show({ relation: 'lmem' })
    fireEvent.click(within(await openPanel()).getByRole('button', { name: 'Șterge lista' }))
    expect(readOwnList('user-1')).toBeNull()
    // Another filter chosen in the meantime stays.
    expect(addressAfter({ relation: 'lmem', county: 'CLUJ' })).toEqual({ county: 'CLUJ' })
    await waitFor(() => expect(asked()).not.toHaveProperty('ownList'))
  })

  it('goes from this tab too when another one deletes it', async () => {
    show()
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    expect(asked().ownList).toHaveLength(2)
    localStorage.clear()
    fireEvent(window, new StorageEvent('storage', { key: null }))
    await waitFor(() => expect(asked()).not.toHaveProperty('ownList'))
  })

  it('asks for the file again once the register has a newer export', async () => {
    saveOwnList('user-1', { ...LIST, edition: 'an-older-one' })
    show()
    expect(within(await openPanel()).getByText(/^Registrul are un export mai nou decât cel în care am căutat lista\./u)).toBeInTheDocument()
  })

  it('never shows under another account', async () => {
    account.id = 'user-2'
    show({ relation: 'lmem' })
    await screen.findByRole('link', { name: 'ASOCIATIA EXEMPLU VERDE' })
    expect(asked()).toEqual({ filter: {}, includeNeighbours: false })
    expect(document.body).not.toHaveTextContent('Membru')
    fireEvent.click(screen.getByRole('button', { name: '1 atenționare' }))
    expect(await screen.findByText('Unele filtre din acest link nu au fost aplicate.')).toBeInTheDocument()
  })
})
