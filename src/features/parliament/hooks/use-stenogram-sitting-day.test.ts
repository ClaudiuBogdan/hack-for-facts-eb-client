import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ParliamentStenogramSessionSchema, type ParliamentStenogramSession } from '@/schemas/parliament'
import type { SittingSpeaker } from '../lib/stenogram-sitting-model'

type Read = { data?: unknown; isPending: boolean; isError: boolean; refetch: () => Promise<unknown> }

/** Each read the hook asks for, by kind, with the options it passed; the answers are set per test. */
const reads = vi.hoisted(() => ({ calls: [] as { kind: string; enabled: boolean | undefined }[], answers: {} as Record<string, Partial<Read>> }))

function answer(kind: string): Read {
  return { data: undefined, isPending: true, isError: false, refetch: vi.fn(() => Promise.resolve()), ...reads.answers[kind] }
}

vi.mock('@tanstack/react-query', () => ({
  useQuery: (options: { kind: string; enabled?: boolean }) => {
    reads.calls.push({ kind: options.kind, enabled: options.enabled })
    // A disabled read stays pending with no data, as TanStack Query reports it.
    return options.enabled === false ? { data: undefined, isPending: true, isError: false, refetch: vi.fn() } : answer(options.kind)
  },
}))
vi.mock('./parliament-hub-queries', () => ({
  parliamentAgendasQuery: () => ({ kind: 'agendas' }),
  parliamentAgendaPointsQuery: () => ({ kind: 'points' }),
  parliamentVotesQuery: () => ({ kind: 'votes' }),
}))
vi.mock('./use-parliament-data', () => ({
  useParliamentChamberComposition: (chamber: string, _search: unknown, options: { enabled?: boolean }) =>
    options.enabled === false ? { data: undefined, isPending: true, isError: false } : answer(`roster-${chamber}`),
}))

const { useStenogramSittingDay } = await import('./use-stenogram-sitting-day')

function session(overrides: Partial<ParliamentStenogramSession> = {}): ParliamentStenogramSession {
  return ParliamentStenogramSessionSchema.parse({
    sessionKey: 'cdep:9095',
    chamber: 'camera_deputatilor',
    sessionDate: '2026-12-07',
    sessionDateSource: 'stenogram_title',
    sourceSystem: 'cdep_stenogram',
    availability: 'COMPLETE',
    sourceUrl: 'https://cdep.ro/steno/1',
    sourceUrlKind: 'exact',
    segmentCount: 3,
    speechCount: 2,
    speakerCount: 2,
    ...overrides,
  })
}

const SPEAKERS = [{ key: '2:2024:1', name: 'Ion Popescu', names: ['Ion Popescu'], mandateKey: '2:2024:1', count: 2, firstPosition: 1, chair: false, guest: false }] satisfies SittingSpeaker[]

function run(hasPrintedPoints: boolean, overrides: Partial<ParliamentStenogramSession> = {}) {
  return renderHook(() => useStenogramSittingDay({ sessionKey: 'cdep:9095', session: session(overrides), speakers: SPEAKERS, hasPrintedPoints })).result.current
}

beforeEach(() => {
  reads.calls = []
  reads.answers = {}
})

describe('useStenogramSittingDay', () => {
  it('reads the Chamber’s plan only when the transcript prints no headings of its own', () => {
    const printed = run(true)
    expect(reads.calls.find((call) => call.kind === 'agendas')?.enabled).toBe(false)
    expect(reads.calls.find((call) => call.kind === 'points')?.enabled).toBe(false)
    expect(printed.agendaPending).toBe(false)
    expect(printed.agendaError).toBe(false)

    reads.calls = []
    const unprinted = run(false)
    expect(reads.calls.find((call) => call.kind === 'agendas')?.enabled).toBe(true)
    expect(unprinted.agendaPending).toBe(true)
  })

  it('never reads the plan for the Senate', () => {
    run(false, { chamber: 'senat' })
    expect(reads.calls.find((call) => call.kind === 'agendas')?.enabled).toBe(false)
  })

  it('reports a failed plan read and retries it', () => {
    const refetch = vi.fn(() => Promise.resolve())
    reads.answers.agendas = { isPending: false, isError: true, refetch }
    const read = run(false)
    expect(read.agendaError).toBe(true)
    expect(read.agendaPending).toBe(false)
    read.retryAgenda()
    expect(refetch).toHaveBeenCalledOnce()
  })

  it('reports a failed roster read, apart from one still pending', () => {
    reads.answers['roster-camera'] = { isPending: false, isError: true }
    const read = run(true)
    expect(read.groupsError).toBe(true)
    expect(read.groupsPending).toBe(false)
  })

  it('reports a failed points read', () => {
    reads.answers.agendas = {
      isPending: false,
      data: { agendas: [{ agendaKey: 'a1', itemCount: 4, sittings: [{ date: '2026-12-07', chamber: 'camera_deputatilor', stenogramSessionKey: null }] }] },
    }
    reads.answers.points = { isPending: false, isError: true }
    const read = run(false)
    expect(read.plannedAgenda?.agendaKey).toBe('a1')
    expect(read.agendaPointsError).toBe(true)
  })
})

it('prefers the exact joint plan over same-day candidates from either assembly', () => {
  const day = { date: '2026-12-07', chamber: 'camera_deputatilor' }
  const joint = { title: 'Ședința comună', agendaKey: 'joint', sittings: [day] }
  const chamber = { agendaKey: 'camera', sittings: [day] }
  const exact = { ...joint, agendaKey: 'matched', sittings: [{ ...day, stenogramSessionKey: 'cdep:9095' }] }
  reads.answers.agendas = { data: { agendas: [chamber, joint, exact] }, isPending: false }
  expect(run(false, { chamber: 'comun' }).plannedAgenda).toMatchObject({ agendaKey: 'matched', link: 'exact' })
  reads.answers.agendas.data = { agendas: [chamber, joint] }
  expect(run(false, { chamber: 'comun' }).plannedAgenda).toMatchObject({ agendaKey: 'joint', link: 'candidate' })
})
