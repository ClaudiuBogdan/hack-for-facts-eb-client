import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { act, createTestQueryClient, renderHook, waitFor } from '@/test/test-utils'
import { groupIdentityQueryOptions } from '../api/group-queries'
import { addCodes, addPick, createDraft, removeMember, type GroupDraft } from '../lib/group-draft'
import { useDraftMembers } from './use-draft-members'

type Answer = (cuis: readonly string[]) => Promise<unknown>
const graphqlQueryMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: graphqlQueryMock,
}))

const NAMES: Readonly<Record<string, string>> = { '4305857': 'MUNICIPIUL CLUJ-NAPOCA', '4485243': 'COMUNA APAHIDA', '4485391': 'COMUNA FLORESTI' }
const UNKNOWN = '999999991'
const answered: Answer = (cuis) =>
  Promise.resolve({
    referencePublicEntities: {
      edges: cuis.filter((cui) => cui in NAMES).map((cui) => ({ node: { cui, name: NAMES[cui], territory: { name: 'LOC', countyName: 'CLUJ' } } })),
    },
  })
const never: Answer = () => new Promise(() => undefined)
const failing: Answer = () => Promise.reject(new Error('down'))

const answerWith = (answer: Answer) =>
  graphqlQueryMock.mockImplementation((_query: string, { filter }: { readonly filter: { readonly cui: { readonly in: readonly string[] } } }) => answer(filter.cui.in))

function setup(draft: GroupDraft) {
  const queryClient = createTestQueryClient()
  const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  return { queryClient, ...renderHook((current: GroupDraft) => useDraftMembers(current), { initialProps: draft, wrapper }) }
}

const pasted = (...cuis: readonly string[]) => createDraft({ cuis })
/** As the list below gives it, and as a search pick may: another place, so the tests see which one a row takes. */
const READ_PLACE = { isUat: false, locality: 'LOC', county: 'CLUJ' }
const CLUJ = { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', place: { isUat: true, locality: 'MUNICIPIUL CLUJ-NAPOCA', county: 'CLUJ' } }

beforeEach(() => {
  graphqlQueryMock.mockReset()
  answerWith(answered)
})

describe('useDraftMembers', () => {
  it('reads nothing for an empty draft', () => {
    const { result } = setup(createDraft())
    expect(result.current).toEqual({ rows: [], unknownCuis: [], retry: null })
    expect(graphqlQueryMock).not.toHaveBeenCalled()
  })

  it('names the codes, newest first, in one read the group page finds again', async () => {
    const { result, queryClient } = setup(pasted('4485391', '4305857'))
    expect(result.current.rows).toEqual([
      { cui: '4485391', name: null, place: null, reading: true },
      { cui: '4305857', name: null, place: null, reading: true },
    ])
    await waitFor(() => {
      expect(result.current.rows).toEqual([
        { cui: '4485391', name: 'COMUNA FLORESTI', place: READ_PLACE, reading: false },
        { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', place: READ_PLACE, reading: false },
      ])
    })
    expect(graphqlQueryMock).toHaveBeenCalledTimes(1)
    expect(queryClient.getQueryData(groupIdentityQueryOptions(['4305857', '4485391']).queryKey)).toHaveLength(2)
  })

  it('calls a code unknown only once the current list has answered', async () => {
    const draft = pasted('4305857', UNKNOWN)
    const { result, rerender } = setup(draft)
    expect(result.current.unknownCuis).toEqual([])
    await waitFor(() => {
      expect(result.current.unknownCuis).toEqual([UNKNOWN])
    })
    expect(result.current.rows.map((row) => row.cui)).toEqual(['4305857'])

    // The answer on hand is the previous list's: it says nothing of the new code.
    answerWith(never)
    rerender(addCodes(removeMember(draft, UNKNOWN), { cuis: ['4485243'], refused: [] }))
    expect(result.current.unknownCuis).toEqual([])
    expect(result.current.rows).toEqual([
      { cui: '4485243', name: null, place: null, reading: true },
      { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', place: READ_PLACE, reading: false },
    ])
  })

  it('keeps the names of a pick and of earlier reads when the next read fails, and asks again', async () => {
    const draft = addPick(pasted('4485243'), CLUJ)
    const { result, rerender } = setup(draft)
    expect(result.current.rows[0]).toEqual({ ...CLUJ, reading: false })
    await waitFor(() => {
      expect(result.current.rows[1]?.name).toBe('COMUNA APAHIDA')
    })
    expect(result.current.retry).toBeNull()

    answerWith(failing)
    rerender(addCodes(draft, { cuis: ['4485391'], refused: [] }))
    await waitFor(() => {
      expect(result.current.retry).not.toBeNull()
    })
    expect(result.current.rows.map(({ name, reading }) => [name, reading])).toEqual([
      [null, false],
      ['MUNICIPIUL CLUJ-NAPOCA', false],
      ['COMUNA APAHIDA', false],
    ])
    expect(result.current.unknownCuis).toEqual([])

    answerWith(answered)
    act(() => result.current.retry?.())
    await waitFor(() => {
      expect(result.current.rows[0]?.name).toBe('COMUNA FLORESTI')
    })
    expect(result.current.retry).toBeNull()
  })

  it('keeps the place a pick came with, and takes the list’s when the pick had none', async () => {
    const nowhere = { ...CLUJ, place: { isUat: true, locality: null, county: null } }
    const { result, rerender } = setup(createDraft({ members: [CLUJ] }))
    expect(result.current.rows[0]?.place).toEqual(CLUJ.place)
    await waitFor(() => {
      expect(graphqlQueryMock).toHaveBeenCalledTimes(1)
    })
    await act(async () => undefined)
    expect(result.current.rows[0]?.place).toEqual(CLUJ.place)

    rerender(createDraft({ members: [nowhere] }))
    expect(result.current.rows[0]?.place).toEqual(READ_PLACE)
  })

  it('shows the place of a pick, however little it says, until the list is read', () => {
    answerWith(never)
    const place = { isUat: true, locality: null, county: null }
    const { result } = setup(createDraft({ members: [{ ...CLUJ, place }] }))
    expect(result.current.rows[0]).toEqual({ ...CLUJ, place, reading: false })
  })

  it('still knows the name of a code taken out and put back', async () => {
    const both = pasted('4305857', '4485243')
    const { result, rerender } = setup(both)
    await waitFor(() => {
      expect(result.current.rows.every((row) => row.name !== null)).toBe(true)
    })
    const one = removeMember(both, '4485243')
    rerender(one)
    await waitFor(() => {
      expect(graphqlQueryMock).toHaveBeenCalledTimes(2)
    })
    answerWith(never)
    rerender(addCodes(one, { cuis: ['4485243', '4485391'], refused: [] }))
    expect(result.current.rows.map((row) => row.name)).toEqual(['COMUNA APAHIDA', null, 'MUNICIPIUL CLUJ-NAPOCA'])
  })
})
