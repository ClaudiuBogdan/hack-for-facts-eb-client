import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import type { ParliamentCommittee } from '@/schemas/parliament'
import type { CommitteesListRead } from '../api/committees-list-api'

const state = vi.hoisted(() => ({
  address: {} as Record<string, unknown>,
  failing: new Set<string>(),
}))

const fetchMock = vi.fn()
vi.mock('../api/committees-list-api', () => ({ fetchCommitteesList: (read: unknown) => fetchMock(read) }))

const navigateMock = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
  Link: ({
    to,
    params,
    search,
    children,
    className,
    title,
    replace,
    'aria-current': ariaCurrent,
  }: {
    to: string
    params?: Record<string, string>
    search?: (previous: Record<string, unknown>) => Record<string, unknown>
    children: ReactNode
    className?: string
    title?: string
    replace?: boolean
    'aria-current'?: 'true' | 'page'
  }) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const next = typeof search === 'function' ? search(state.address) : {}
    const query = new URLSearchParams(Object.entries(next).map(([key, value]) => [key, String(value)])).toString()
    return (
      <a href={query ? `${path}?${query}` : path} className={className} title={title} aria-current={ariaCurrent} data-replace={replace ? 'true' : undefined}>
        {children}
      </a>
    )
  },
}))

import { CommitteesChambersList } from './committees-chambers-list'

const rows = (count: number, over: Partial<ParliamentCommittee> & { readonly chamber: string; readonly prefix: string }): ParliamentCommittee[] =>
  Array.from({ length: count }, (_, index) => ({
    committeeKey: `${over.prefix}-${String(index)}`,
    chamber: over.chamber,
    name: `Comisia pentru ${over.prefix} ${String(index).padStart(2, '0')}`,
    legislature: over.legislature ?? '2024',
    ...(over.committeeType === undefined ? {} : { committeeType: over.committeeType }),
    sourceUrl: 'https://www.cdep.ro/',
  }))

// The dev API's 2024 list (9 Dec 2026): Camera 28 permanent + 10 special, Senate 23 permanent + 10 joint.
const DIRECTORY: readonly ParliamentCommittee[] = [
  ...rows(28, { chamber: 'camera_deputatilor', prefix: 'cp', committeeType: 'permanent' }),
  ...rows(10, { chamber: 'camera_deputatilor', prefix: 'cs', committeeType: 'special' }),
  ...rows(23, { chamber: 'senat', prefix: 'sp', committeeType: 'permanent' }),
  ...rows(10, { chamber: 'senat', prefix: 'sj', committeeType: 'joint' }),
  // 2020: the Senate's rows carry no type.
  ...rows(4, { chamber: 'camera_deputatilor', prefix: 'old-cp', committeeType: 'permanent', legislature: '2020' }),
  ...rows(3, { chamber: 'senat', prefix: 'old-s', legislature: '2020' }),
]

function serve(read: CommitteesListRead) {
  if (state.failing.has(read.chamber ?? 'directory')) return Promise.reject(new Error('dev API 500'))
  const committees = DIRECTORY.filter(
    (row) => (!read.chamber || row.chamber === read.chamber) && (!read.legislature || row.legislature === read.legislature) && (!read.q || row.name.includes(read.q)),
  )
  const ordered = read.sort === 'LEGISLATURE_DESC' ? [...committees].sort((a, b) => (b.legislature ?? '').localeCompare(a.legislature ?? '')) : committees
  return Promise.resolve({ committees: ordered, hasNextPage: false })
}

function show(search: Record<string, unknown>) {
  state.address = { lang: 'en', ...search }
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <CommitteesChambersList search={search} />
    </QueryClientProvider>,
  )
}

const reads = () => fetchMock.mock.calls.map(([read]) => read as CommitteesListRead)
const committeeLinks = () => screen.getAllByRole('link').filter((link) => /^\/parlament\/comisii\/[^?]/u.test(link.getAttribute('href') ?? ''))

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockImplementation(serve)
  navigateMock.mockReset()
  state.failing = new Set()
})

describe('the Comisii list, chamber by chamber', () => {
  it('lists the 2024 committees by default: 38 + 33 = 71, in two reads bound to the legislature', async () => {
    show({})
    await waitFor(() => expect(committeeLinks()).toHaveLength(71))
    expect(reads()).toEqual(
      expect.arrayContaining([
        { chamber: 'camera_deputatilor', legislature: '2024', q: undefined, sort: 'NAME', first: 100 },
        { chamber: 'senat', legislature: '2024', q: undefined, sort: 'NAME', first: 100 },
      ]),
    )
    expect(reads()).toHaveLength(2)

    const camera = screen.getByRole('heading', { level: 2, name: /Camera Deputaților/u })
    const senate = screen.getByRole('heading', { level: 2, name: /Senat/u })
    expect(camera).toHaveTextContent('38 de comisii')
    expect(senate).toHaveTextContent('33 de comisii')
    // The type is a caption inside each chamber's column.
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Permanente28', 'Speciale10', 'Permanente23', 'Comune10'])
    // A row is the name alone, a link to the committee's page that keeps the language.
    expect(committeeLinks()[0]).toHaveAttribute('href', '/parlament/comisii/cp-0?lang=en')
    expect(committeeLinks()[0]).toHaveAttribute('title', 'Comisia pentru cp 00')
  })

  it('shows one chamber from the rows in hand: a change of chamber reads nothing', async () => {
    show({ chamber: 'senat' })
    await waitFor(() => expect(committeeLinks()).toHaveLength(33))
    expect(reads().map((read) => read.chamber).sort()).toEqual(['camera_deputatilor', 'senat'])
    expect(screen.queryByRole('heading', { level: 2, name: /Camera Deputaților/u })).not.toBeInTheDocument()
  })

  it('reads "Toate legislaturile" in one request with no legislature, one section per legislature, the latest open', async () => {
    const { container } = show({ legislatura: 'all' })
    await waitFor(() => expect(container.querySelectorAll('details')).toHaveLength(2))
    expect(reads()).toEqual([{ q: undefined, sort: 'LEGISLATURE_DESC', first: 1000 }])
    expect(reads()[0]).not.toHaveProperty('legislature', null)
    const sections = [...container.querySelectorAll('details')]
    expect(sections.map((section) => [section.querySelector('summary > span')?.textContent, section.open])).toEqual([
      ['Legislatura 2024', true],
      ['Legislatura 2020', false],
    ])
    // Each legislature is a heading a screen reader can reach (review C5): outside the `<summary>`, which is a button,
    // and outside the `<details>`, so a closed section keeps it.
    const headings = screen.getAllByRole('heading', { level: 2, name: /^Legislatura/u })
    expect(headings.map((heading) => heading.textContent)).toEqual(['Legislatura 2024', 'Legislatura 2020'])
    for (const heading of headings) {
      expect(heading.closest('summary')).toBeNull()
      expect(heading.closest('details')).toBeNull()
    }
    expect(container.querySelector('summary h2, summary [role="heading"]')).toBeNull()
  })

  it('says how many committees a type filter leaves out for having no type, with a way to show every type', async () => {
    show({ legislatura: 2020, tip: 'permanent' })
    await waitFor(() => expect(committeeLinks()).toHaveLength(4))
    expect(screen.getByText('3 comisii din această listă nu au tipul publicat și nu apar la acest filtru.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Arată toate tipurile' })).toHaveAttribute('href', '.?lang=en&legislatura=2020')
  })

  it('names the untyped group "Tip nepublicat" when every type is shown', async () => {
    show({ legislatura: '2020' })
    await waitFor(() => expect(committeeLinks()).toHaveLength(7))
    expect(screen.getByRole('heading', { level: 3, name: /Tip nepublicat/u })).toHaveTextContent('Tip nepublicat3')
  })

  it('names a failed chamber, with a retry, above the other chamber’s rows', async () => {
    state.failing.add('senat')
    show({})
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('Comisiile Senatului nu au putut fi încărcate')).toBeInTheDocument()
    expect(committeeLinks()).toHaveLength(38)

    state.failing.clear()
    fireEvent.click(within(alert).getByRole('button', { name: 'Reîncearcă' }))
    await waitFor(() => expect(committeeLinks()).toHaveLength(71))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not say that no committee matches while one chamber’s list is missing', async () => {
    // Every joint committee of 2024 is in the Senate's list, and that is the read that failed.
    state.failing.add('senat')
    show({ tip: 'joint' })
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('Comisiile Senatului nu au putut fi încărcate')).toBeInTheDocument()
    expect(screen.queryByText('Nicio comisie nu corespunde filtrelor')).not.toBeInTheDocument()

    state.failing.clear()
    fireEvent.click(within(alert).getByRole('button', { name: 'Reîncearcă' }))
    await waitFor(() => expect(committeeLinks()).toHaveLength(10))
  })

  it('says a failed read is not an empty list', async () => {
    state.failing.add('directory')
    show({ legislatura: 'all' })
    expect(await screen.findByText('Lista comisiilor nu a putut fi încărcată')).toBeInTheDocument()
    expect(screen.queryByText('Nicio comisie nu corespunde filtrelor')).not.toBeInTheDocument()
  })

  it('sends the search to the server and, with nothing found, offers to clear the filters (legislature and language kept)', async () => {
    show({ q: 'zzzz', chamber: 'senat', legislatura: 2020 })
    expect(await screen.findByText('Nicio comisie nu corespunde filtrelor')).toBeInTheDocument()
    expect(reads()).toEqual(expect.arrayContaining([{ chamber: 'senat', legislature: '2020', q: 'zzzz', sort: 'NAME', first: 100 }]))
    expect(screen.getByRole('link', { name: 'Șterge filtrele' })).toHaveAttribute('href', '.?lang=en&legislatura=2020')
  })

  it('writes the chamber as a link that keeps the language, leaves the default out, and replaces the address (a filter)', async () => {
    show({ chamber: 'senat', tip: 'joint' })
    const cells = within(screen.getByRole('group', { name: 'Filtru cameră' })).getAllByRole('link')
    expect(cells.map((cell) => [cell.getAttribute('href'), cell.getAttribute('aria-current')])).toEqual([
      ['.?lang=en&tip=joint', null],
      ['.?lang=en&chamber=camera_deputatilor&tip=joint', null],
      ['.?lang=en&chamber=senat&tip=joint', 'true'],
    ])
    // Filters replace, pages push (review C6): Back leaves the list, it does not step through the chambers picked.
    expect(cells.every((cell) => cell.getAttribute('data-replace') === 'true')).toBe(true)
    await waitFor(() => expect(committeeLinks()).toHaveLength(10))
  })
})
