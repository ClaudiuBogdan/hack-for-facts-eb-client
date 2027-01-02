import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { day, event } from '@/features/elections/test/catalog-fixtures'

const hooks = vi.hoisted(() => ({
  turnoutDays: { isPending: false, isError: false, data: [] as unknown[] } as Record<string, unknown>,
  annulled: new Set<string>(),
}))

vi.mock('@/features/elections/analytics/hooks/use-elections-analytics', () => ({
  useTurnoutDays: () => hooks.turnoutDays,
  useAnnulledDays: () => hooks.annulled,
}))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ children, className }: { readonly children: ReactNode; readonly className?: string }) => (
    <a href="/alegeri/x" className={className}>
      {children}
    </a>
  ),
}))

const { ShareBars } = await import('./front-door-parts')
const { TurnoutBand } = await import('./front-door-turnout')
const { LatestPanel } = await import('./elections-front-door-page')

const turnoutDay = (key: string, voted: number | null, rate: number | null = null) => ({ key, voted, registered: null, rate, notes: [], abroad: null, abroadShare: null, unchecked: false })

beforeEach(() => {
  hooks.turnoutDays = { isPending: false, isError: false, data: [] }
  hooks.annulled = new Set()
})

it('keeps named contenders without a percentage and labels a reported-vote share', () => {
  render(<ShareBars pct={(share) => `${100 * share}%`} rows={[
    { key: 'a', name: 'Ion Exemplu', line: 'ind', share: null },
    { key: 'b', name: 'Ana Exemplu', line: 'ind', share: 0.75, reportedBasis: true },
  ]} />)
  const rows = screen.getAllByRole('listitem')
  expect(rows[0]).toHaveTextContent('Ion Exemplu—')
  expect(rows[1]).toHaveTextContent('75% din voturile raportate')
})

it('never cuts a name, whatever the column', () => {
  const name = 'Alianța Dreapta Unită USR - PMP - Forța Dreptei'
  render(<ShareBars pct={(share) => `${100 * share}%`} rows={[{ key: 'a', name, line: 'other', share: 0.18 }]} />)
  const label = screen.getByText(name)
  expect(label).not.toHaveClass('truncate')
  expect(label).toHaveClass('break-words')
  expect(label).toHaveAttribute('title', name)
})

it('keeps the printed label of a shortened name', () => {
  render(<ShareBars pct={(share) => `${100 * share}%`} rows={[{ key: 'a', name: 'ADU', full: 'Alianța Dreapta Unită', line: 'other', share: 0.18 }]} />)
  expect(screen.getByText('ADU')).toHaveAttribute('title', 'Alianța Dreapta Unită')
})

describe('the front door’s turnout band', () => {
  it('outlines a day the data has no count for, never a column of 0, and says so', () => {
    hooks.turnoutDays = { isPending: false, isError: false, data: [turnoutDay('p1990', 10_000_000), turnoutDay('c1990', null)] }
    render(<TurnoutBand />)
    const chart = screen.getByRole('img')
    expect(chart.getAttribute('aria-label')).toContain('numărul votanților nu e în date')
    const missing = chart.querySelector('[data-day="c1990"]')
    expect(missing?.className).toContain('border-dashed')
    expect(missing?.getAttribute('style') ?? '').not.toContain('height: 0')
    expect(screen.getByText('nu e în date')).toBeInTheDocument()
  })

  it('hatches an annulled round, and gives the rate only where it is served', () => {
    hooks.turnoutDays = { isPending: false, isError: false, data: [turnoutDay('p2024', 9_000_000), turnoutDay('p2025b', 11_640_000, 0.6472)] }
    hooks.annulled = new Set(['p2024'])
    render(<TurnoutBand />)
    const label = screen.getByRole('img').getAttribute('aria-label') ?? ''
    expect(label).toContain('tur anulat')
    expect(label).toMatch(/64[.,]7\s*%/)
    expect(label.split(';')[0]).not.toContain('%')
    expect(screen.getByRole('img').querySelector('[data-day="p2024"]')?.className).toContain('repeating-linear-gradient')
  })

  it('says each ballot, as the turnout tile counts them, not each voting day (review, 13 December 2026)', () => {
    hooks.turnoutDays = { isPending: true, isError: false, data: undefined }
    const { unmount } = render(<TurnoutBand />)
    expect(screen.getByText('Aici apar toate scrutinele pe țară, cu câți au votat la fiecare.')).toBeInTheDocument()
    unmount()
    hooks.turnoutDays = { isPending: false, isError: false, data: [turnoutDay('eu2024', 7_000_000), turnoutDay('lc2024', 8_000_000)] }
    render(<TurnoutBand />)
    expect(screen.getByText(/^Fiecare scrutin pe țară: prezidențiale/u)).toBeInTheDocument()
    expect(screen.getByText('Prezența, scrutin cu scrutin și pe județe')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/zi(le)? de vot|zi cu zi/u)
  })
})

it('gives the number of voters by ballot, and says why no national rate stands beside it', () => {
  hooks.turnoutDays = { isPending: false, isError: false, data: [turnoutDay('eu2024', 9_000_000)] }
  render(<TurnoutBand />)
  expect(screen.getByText('Fiecare scrutin pe țară: prezidențiale, parlamentare, europarlamentare și locale.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Despre aceste cifre' }))
  expect(screen.getByRole('dialog')).toHaveTextContent(/^Listele de alegători nu numără aceeași populație .* așa că nu arătăm o rată pe țară\.$/u)
})

describe('the head’s latest elections', () => {
  const runoff = event({ eventKey: 'ro:presidential:2025', family: 'presidential', year: 2025, occurrences: [day('2025-05-04', { occurrenceKey: 'ro:presidential:2025:2025-05-04' }), day('2025-05-18', { occurrenceKey: 'ro:presidential:2025:2025-05-18' })] })

  it('waits for the turnout read without showing a dash', () => {
    hooks.turnoutDays = { isPending: true, isError: false, data: undefined }
    render(<LatestPanel events={[runoff]} />)
    expect(screen.getByRole('link')).toHaveTextContent('Prezidențiale 2025, turul 2')
    expect(screen.getByRole('link')).not.toHaveTextContent('—')
  })

  it('shows how many voted where no rate is served, and a dash where neither is', () => {
    hooks.turnoutDays = { isPending: false, isError: false, data: [turnoutDay('p2025b', 11_640_000)] }
    const { unmount } = render(<LatestPanel events={[runoff]} />)
    expect(screen.getByRole('link')).toHaveTextContent(/11[.,]64 mil\./)
    expect(screen.getByRole('link')).toHaveTextContent('au votat')
    unmount()
    hooks.turnoutDays = { isPending: false, isError: false, data: [] }
    render(<LatestPanel events={[runoff]} />)
    expect(screen.getByRole('link')).toHaveTextContent('—')
  })
})

it('counts two ballots on the same calendar day', async () => {
  const { AllElectionsBand } = await import('./front-door-lists')
  const occurrences = [day('2024-06-09')]
  render(<AllElectionsBand events={[event({ occurrences }), event({ eventKey: 'ro:european:2024', family: 'european', occurrences })]} pending={false} complete />)
  expect(screen.getByText(/2 scrutine/u)).toBeVisible()
})
