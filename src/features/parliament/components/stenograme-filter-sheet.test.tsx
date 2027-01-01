import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Sheet } from '@/components/ui/sheet'
import type { StenogrameModel } from '../hooks/use-stenograme-model'

const people = [
  {
    personId: '27195',
    name: 'Iliescu Ion',
    mandates: [
      { mandateKey: '1:2004:1', chamber: 'senat', legislature: '2004' },
      { mandateKey: '1:1996:1', chamber: 'senat', legislature: '1996' },
    ],
  },
  {
    personId: '27371',
    name: 'Iliescu Ion',
    mandates: [
      { mandateKey: '1:2000:1', chamber: 'senat', legislature: '2000' },
      { mandateKey: '2:1990:1', chamber: 'camera_deputatilor', legislature: '1990' },
    ],
  },
]

vi.mock('../hooks/use-stenograme-lists', () => ({
  useStenogrameSpeakerSearch: (term: string) => ({ data: term.length >= 2 ? people : undefined, isLoading: false, isError: false, isPlaceholderData: false, refetch: vi.fn() }),
}))
vi.mock('../hooks/use-parliament-data', () => ({ useParliamentMember: () => ({ data: undefined }) }))
vi.mock('@/lib/hooks/useDebouncedValue', () => ({ useDebouncedValue: (value: string) => value }))

const { StenogrameFilterSheet } = await import('./stenograme-filter-sheet')
const { describeMandates } = await import('../lib/stenograme-labels')

function model(overrides: Partial<StenogrameModel> = {}): StenogrameModel {
  return {
    search: {},
    view: 'sedinte',
    q: undefined,
    // The sheet reads no rows.
    speechSearch: {} as StenogrameModel['speechSearch'],
    ranked: false,
    speaker: { kind: 'none' },
    mandateKeys: undefined,
    speakerReady: true,
    years: [2026, 2025],
    year: 2026,
    yearApplies: true,
    yearReady: true,
    activityFilter: undefined,
    activeCount: 0,
    selectedDay: undefined,
    commit: vi.fn(),
    clearAll: vi.fn(),
    ...overrides,
  }
}

describe('describeMandates', () => {
  it('tells namesakes apart by chamber and legislature, newest first', () => {
    expect(describeMandates(people[0]!.mandates)).toBe('Senat 2004, 1996')
    expect(describeMandates(people[1]!.mandates)).toBe('Senat 2000 · Camera Deputaților 1990')
  })
})

describe('the speaker in the filter sheet', () => {
  it('finds people across legislatures and writes the person, dropping a mandate speaker', async () => {
    const commit = vi.fn()
    render(<Sheet defaultOpen><StenogrameFilterSheet model={model({ commit })} /></Sheet>)
    const field = screen.getByRole('combobox', { name: 'Vorbitor' })
    await userEvent.type(field, 'Iliescu')
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(screen.getByRole('option', { name: /Senat 2000 · Camera Deputaților 1990/u })).toBeInTheDocument()
    // The arrow keys move over the matches; Enter picks the one shown as active.
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(commit).toHaveBeenCalledWith({ persoana: 27371, vorbitor: undefined })
  })

  it('shows the chosen speaker as a chip that clears both speaker keys', async () => {
    const commit = vi.fn()
    render(<Sheet defaultOpen><StenogrameFilterSheet model={model({ commit, speaker: { kind: 'mandate', mandateKey: '2:2024:1' } })} /></Sheet>)
    expect(screen.queryByRole('combobox', { name: 'Vorbitor' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /vorbitorul/u }))
    expect(commit).toHaveBeenCalledWith({ vorbitor: undefined, persoana: undefined })
  })

  it('offers the availability on sittings only', () => {
    const { unmount } = render(<Sheet defaultOpen><StenogrameFilterSheet model={model()} /></Sheet>)
    expect(screen.getByText('Ce se poate citi')).toBeInTheDocument()
    unmount()
    render(<Sheet defaultOpen><StenogrameFilterSheet model={model({ view: 'interventii' })} /></Sheet>)
    expect(screen.queryByText('Ce se poate citi')).toBeNull()
  })
})

it('names the three states of a transcript, the first without a word on how much of it there is', () => {
  render(<Sheet defaultOpen><StenogrameFilterSheet model={model()} /></Sheet>)
  for (const name of ['Transcriere', 'Transcriere parțială', 'Doar linkul oficial']) expect(screen.getByRole('button', { name })).toBeInTheDocument()
})
