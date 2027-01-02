import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentGroup, ParliamentMember } from '@/schemas/parliament'
import { parseGroupDetailSearch } from '../lib/group-roster'

const settled = <T,>(data: T) => ({ data, isLoading: false, isPending: false, isError: false, refetch: vi.fn() })
const senator = (memberId: string, firstName: string, lastName: string) =>
  ({ memberId, firstName, lastName, chamber: 'senat', groupId: 'pnl-senat', groupName: 'PNL', judetSlug: 'cluj', judetName: 'CLUJ' }) as ParliamentMember
const ROSTER = [senator('1:2024:1', 'Mircea', 'Abrudean'), senator('1:2024:2', 'Mircea', 'Popa')]

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentGroup: () => settled({ groupId: 'pnl-senat', chamber: 'senat', name: 'PNL', memberCount: 2 } satisfies ParliamentGroup),
  useParliamentGroupMembers: () => settled(ROSTER),
  useParliamentGroupCohesion: () => settled([]),
}))

// The page's address, as the route reads it: `parseGroupDetailSearch` trims the name.
const address = vi.hoisted(() => ({ search: {} as Record<string, unknown>, changed: () => {} }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a>,
  useSearch: () => address.search,
  useNavigate: () => (to: { readonly search: (previous: Record<string, unknown>) => Record<string, unknown> }) => {
    address.search = { ...parseGroupDetailSearch(to.search(address.search)) }
    address.changed()
  },
}))

const { ParliamentGroupDetailPage } = await import('./parliament-group-detail-page')

function Page() {
  const [, setVersion] = useState(0)
  address.changed = () => setVersion((version) => version + 1)
  return <ParliamentGroupDetailPage groupId="pnl-senat" />
}

describe('the name search of a group', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    address.search = {}
  })
  afterEach(() => vi.useRealTimers())

  it('takes a name with its space, as the page prints it, however slowly it is typed', () => {
    render(<Page />)
    const field = screen.getByLabelText('Caută după nume')
    for (const letter of 'Mircea Abrudean') {
      fireEvent.change(field, { target: { value: `${(field as HTMLInputElement).value}${letter}` } })
      act(() => void vi.advanceTimersByTime(400))
    }
    expect(field).toHaveValue('Mircea Abrudean')
    expect(address.search).toMatchObject({ q: 'Mircea Abrudean' })
    expect(screen.getByText('Mircea Abrudean')).toBeInTheDocument()
    expect(screen.queryByText('Mircea Popa')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(screen.getByLabelText('Caută după nume')).toHaveValue('')
    expect(screen.getByText('Mircea Popa')).toBeInTheDocument()
  })

  it('drops a name still being typed when the filters are cleared', () => {
    address.search = { judet: 'cluj' }
    render(<Page />)
    fireEvent.change(screen.getByLabelText('Caută după nume'), { target: { value: 'Abrudean' } })
    fireEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    act(() => void vi.advanceTimersByTime(1000))
    expect(screen.getByLabelText('Caută după nume')).toHaveValue('')
    expect(address.search).toEqual({})
  })
})
