import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentGroupVoteBreakdown } from '@/schemas/parliament'

/** The bars come in their own chunk, after the page: what the server draws, and what a chunk that fails leaves. */

const GROUPS = [
  { groupId: 'psd', groupName: 'PSD', pentru: 60, impotriva: 2, abtinere: 0, nuAVotat: 0, conflicting: 0, unknown: 0 },
  { groupId: 'usr', groupName: 'USR', pentru: 0, impotriva: 38, abtinere: 0, nuAVotat: 0, conflicting: 0, unknown: 0 },
] as unknown as readonly ParliamentGroupVoteBreakdown[]
const PROPS = { groups: GROUPS, groupColors: {}, pentruTotal: 60, impotrivaTotal: 40, onDownloadResults: () => undefined }

const quietImport = vi.hoisted(() => vi.fn((load: () => Promise<unknown>) => load()))
vi.mock('@/lib/quiet-chunk-load', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/quiet-chunk-load')>()), quietImport }))
vi.mock('@/components/charts/safe-responsive-container', () => ({
  SafeResponsiveContainer: ({ children }: { readonly children?: ReactNode }) => <div>{children}</div>,
}))
vi.mock('recharts', () => ({
  BarChart: ({ data, children }: { readonly data: ReadonlyArray<{ readonly label: string }>; readonly children?: ReactNode }) => (
    <div>
      <ul>{data.map((row) => <li key={row.label}>{row.label}</li>)}</ul>
      {children}
    </div>
  ),
  Bar: ({ name, fill }: { readonly name: string; readonly fill: string }) => <span data-testid="bar" data-fill={fill}>{name}</span>,
  YAxis: ({ ticks }: { readonly ticks: readonly number[] }) => <span data-testid="ticks">{ticks.join(' ')}</span>,
  XAxis: () => null,
  CartesianGrid: () => null,
  Legend: () => null,
  Tooltip: () => null,
}))

afterEach(() => {
  quietImport.mockClear()
  vi.doUnmock('./vote-party-plot')
  vi.resetModules()
})

describe('VotePartyChart', () => {
  it('draws the heading, the reserved box and the download on the server, before the bars’ code', async () => {
    const { VotePartyChart } = await import('./vote-party-chart')
    const html = renderToString(<VotePartyChart {...PROPS} />)
    expect(html).toContain('Voturi pe grupuri parlamentare')
    expect(html).toContain('h-[22rem]')
    expect(html).toContain('Descarcă rezultatele')
    expect(html).not.toContain('Pentru (60)')
    expect(quietImport).not.toHaveBeenCalled()
  })

  it('then draws one bar per group in the same box, with the axis to the next fifty', async () => {
    const { VotePartyChart } = await import('./vote-party-chart')
    const { container } = render(<VotePartyChart {...PROPS} />)
    const box = container.querySelector('[class~="h-[22rem]"]')
    expect(await screen.findByText('Pentru (60)')).toBeInTheDocument()
    expect(box).toContainElement(screen.getByText('Împotrivă (40)'))
    expect(screen.getAllByTestId('bar').map((bar) => bar.textContent)).toEqual(['PSD', 'USR'])
    expect(screen.getByTestId('ticks')).toHaveTextContent(/^0 50 100$/u)
  })

  it('heads the bars with a dash where the source published no totals, and measures them by the groups', async () => {
    const { VotePartyChart } = await import('./vote-party-chart')
    render(<VotePartyChart {...PROPS} totalsMissing pentruTotal={0} impotrivaTotal={0} />)
    expect(await screen.findByText('Pentru (–)')).toBeInTheDocument()
    expect(screen.getByText('Împotrivă (–)')).toBeInTheDocument()
    expect(screen.getByTestId('ticks')).toHaveTextContent(/^0 50 100$/u)
  })

  it('keeps the page and says so when the bars’ code does not load', async () => {
    vi.doMock('./vote-party-plot', () => {
      throw new Error('Failed to fetch dynamically imported module')
    })
    const { VotePartyChart } = await import('./vote-party-chart')
    render(<VotePartyChart {...PROPS} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Această parte nu s-a încărcat.')
    expect(screen.getByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Voturi pe grupuri parlamentare' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Descarcă rezultatele' })).toBeInTheDocument()
  })
})
