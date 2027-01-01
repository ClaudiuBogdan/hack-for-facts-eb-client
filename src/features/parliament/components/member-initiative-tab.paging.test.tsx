import { act, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { ParliamentMember, ParliamentMemberInitiativesList } from '@/schemas/parliament'
import { MemberInitiativeTab } from './member-initiative-tab'

/** The tab with its real read: the answer for one page stays on screen while the next one loads. */

vi.mock('@tanstack/react-router', async (original) => ({ ...(await original<object>()), Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('@/components/auth/use-paging-gate', () => ({ useHoldLaterPage: () => false, usePagingGate: () => 'open' }))
const read = vi.hoisted(() => vi.fn())
vi.mock('../api/parliament-api', async (original) => ({ ...(await original<object>()), fetchParliamentMemberInitiatives: read }))

const member = { memberId: 'm-1', firstName: 'Ion', lastName: 'Popescu', chamber: 'camera' } as unknown as ParliamentMember
const answer = (titles: readonly string[]) => ({ initiatives: titles.map((title) => ({ initiativeId: title, title })), total: 25, page: 3, pageSize: 10, totalPages: 3 }) as unknown as ParliamentMemberInitiativesList

it('waits for the last page after an address past it, and never calls the record empty on the way', async () => {
  let arrive = (_answer: ParliamentMemberInitiativesList) => {}
  read.mockImplementation((_member: string, page: number) => (page === 99 ? Promise.resolve(answer([])) : new Promise((resolve) => { arrive = resolve })))
  const asked: number[] = []
  function Tab() {
    const [page, setPage] = useState(99)
    return <MemberInitiativeTab member={member} page={page} onPage={(next) => { asked.push(next); setPage(next) }} />
  }
  render(<QueryClientProvider client={new QueryClient()}><Tab /></QueryClientProvider>)
  await waitFor(() => expect(read).toHaveBeenCalledWith('m-1', 3, 10))
  // The empty answer for page 99 is still what the read holds.
  expect(screen.getByRole('status')).toBeInTheDocument()
  expect(screen.queryByText(/Nu există inițiative legislative/u)).toBeNull()
  await act(async () => arrive(answer(['Ultima inițiativă'])))
  expect(await screen.findByText('Ultima inițiativă')).toBeInTheDocument()
  expect(asked).toEqual([3])
})
