import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { MonthsGrid, YearsChart, type YearColumn, type YearsChartText } from './profile-time-charts'

vi.mock('@tanstack/react-router', () => ({
  useMatches: () => false,
  Link: ({ children, to, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly search?: unknown }) => (
    <a href={to} data-search={JSON.stringify(search ?? {})} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/**
 * The profile pages' time charts, with plain props: the supplier page and the
 * institution page give them their own words and columns.
 */

const TEXT: YearsChartText = {
  contractsLegend: 'Contracte atribuite, număr',
  contractsHead: 'Contracte atribuite',
  unknownText: 'contractele nu pot fi citite acum',
  unknownShort: 'contracte necitite',
  partiesHead: 'Firme',
  partiesTip: (count) => `${count} firme`,
  caption: 'Achizițiile, pe ani',
}

const column = (year: number, overrides: Partial<YearColumn> = {}): YearColumn => ({
  year,
  value: year >= 2018 ? 1_000_000 * (year - 2017) : null,
  count: year >= 2018 ? 10 : null,
  contracts: 3,
  parties: null,
  part: false,
  published: year >= 2018,
  ...overrides,
})

const wrap = (node: ReactNode) => render(<TooltipProvider>{node}</TooltipProvider>)

describe('YearsChart', () => {
  it('says the year in progress is computed by Transparenta.eu only where its caller sums it', () => {
    const columns = [column(2025), column(2026, { part: true })]
    const { unmount } = wrap(<YearsChart columns={columns} picked={2025} hasDirect partYear={2026} through="2026-05" text={TEXT} partComputed onChoice={vi.fn()} />)
    expect(screen.getByText(/^2026: an incomplet, până în .+, calculat de Transparenta\.eu din lunile publicate$/u)).toBeInTheDocument()
    unmount()
    // A bar the API counts itself (a supplier's contracts): no such words.
    wrap(<YearsChart columns={columns} picked={2025} hasDirect={false} partYear={2026} through="2026-05" text={TEXT} onChoice={vi.fn()} />)
    expect(screen.getByText(/^2026: an incomplet, până în /u).textContent).not.toContain('Transparenta.eu')
  })

  it('says once for the whole chart when every year is a sum of months (the supplier page)', () => {
    const columns = [column(2025), column(2026, { part: true })]
    wrap(<YearsChart columns={columns} picked={2025} hasDirect partYear={2026} through="2026-05" text={TEXT} allComputed onChoice={vi.fn()} />)
    expect(screen.getAllByText(/calculat[ăe]* de Transparenta\.eu/u)).toHaveLength(1)
    expect(screen.getByText('Achizițiile directe pe ani: sume calculate de Transparenta.eu din lunile publicate.')).toBeInTheDocument()
    expect(screen.getByText(/^2026: an incomplet, până în /u).textContent).not.toContain('Transparenta.eu')
  })

  it('keeps its table for assistive technology in a clipped box of its own, so a phone never scrolls sideways', () => {
    // `sr-only` on a table does not narrow it (its columns hold it wide); the box around it does, wherever the chart is drawn.
    wrap(<YearsChart columns={[column(2019), column(2020)]} picked={2020} hasDirect partYear={null} through={null} text={TEXT} onChoice={vi.fn()} />)
    const table = screen.getByRole('table', { name: 'Achizițiile, pe ani' })
    expect(table).not.toHaveClass('sr-only')
    expect(table.parentElement).toHaveClass('sr-only')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
  })

  it('hatches a year whose direct purchases are not published, never drawing it as none, and keeps its contracts', () => {
    const onChoice = vi.fn()
    wrap(<YearsChart columns={[column(2017), column(2018), column(2020)]} picked={2017} hasDirect partYear={null} through={null} text={TEXT} onChoice={onChoice} />)
    const early = screen.getByRole('button', { name: /^2017,/u })
    expect(early).toHaveAttribute('aria-label', '2017, achiziții directe nepublicate, 3 contracte')
    expect(early).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('achiziții directe nepublicate (înainte de 2018)')).toBeInTheDocument()
    // The table for assistive technology says it too.
    const row = screen.getByRole('rowheader', { name: '2017' }).closest('tr')!
    expect(within(row).getAllByText('nepublicate')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: /^2020,/u }))
    expect(onChoice).toHaveBeenCalledWith(2020)
  })

  it('draws the contracts of the year in progress unfinished too, as the purchases above them', () => {
    wrap(<YearsChart columns={[column(2025), column(2026, { part: true })]} picked={2025} hasDirect partYear={2026} through="2026-05" text={TEXT} onChoice={vi.fn()} />)
    const contracts = (year: number) => [...screen.getByRole('button', { name: new RegExp(`^${year},`, 'u') }).querySelectorAll('span.w-1\\/2')].map((bar) => bar.className).join()
    expect(contracts(2026)).toContain('border-dashed')
    expect(contracts(2026)).toContain('bg-chart-2/20')
    expect(contracts(2025)).toContain('bg-chart-2')
    expect(contracts(2025)).not.toContain('border-dashed')
  })

  it('counts the contracts in its page’s own words, in the column’s name and its tooltip', () => {
    const text = { ...TEXT, contractsText: (count: number) => `${count} de amândouă felurile` }
    wrap(<YearsChart columns={[column(2025)]} picked={null} hasDirect partYear={null} through={null} text={text} onChoice={vi.fn()} />)
    const year = screen.getByRole('button', { name: /^2025, .+, 10 achiziții directe, 3 de amândouă felurile$/u })
    fireEvent.focus(year)
    expect(screen.getByRole('tooltip')).toHaveTextContent('3 de amândouă felurile')
  })

  it('thins the year labels past ten columns on narrow screens, the picked year always named', () => {
    const columns = Array.from({ length: 12 }, (_, index) => column(2015 + index))
    const { container } = wrap(<YearsChart columns={columns} picked={2016} hasDirect partYear={null} through={null} text={TEXT} onChoice={() => undefined} />)
    const shortLabels = [...container.querySelectorAll('button span.lg\\:hidden')]
    expect(shortLabels).toHaveLength(12)
    const hidden = shortLabels.filter((label) => label.classList.contains('invisible')).map((label) => label.textContent)
    // Every second one from the newest is shown; 2016, the picked year, too.
    expect(hidden).toEqual(['’15', '’17', '’19', '’21', '’23', '’25'])
  })

  it('says a year with no figure as unknown money, never as no purchases', () => {
    wrap(<YearsChart columns={[column(2019, { value: null, count: null })]} picked={null} hasDirect partYear={null} through={null} text={TEXT} onChoice={() => undefined} />)
    fireEvent.focus(screen.getByRole('button', { name: /^2019,/u }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('fără valoare publicată')
    expect(screen.getByRole('tooltip')).not.toHaveTextContent('nicio achiziție directă')
  })

  it('says the year’s parties in the tooltip with the page’s own words', () => {
    wrap(<YearsChart columns={[column(2019, { parties: 42 })]} picked={null} hasDirect partYear={null} through={null} text={TEXT} onChoice={() => undefined} />)
    fireEvent.focus(screen.getByRole('button', { name: /^2019,/u }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('42 firme')
  })
})

describe('MonthsGrid', () => {
  it('leaves the months after the cutoff open, gives the grid one tab stop and links a year with money', () => {
    const months = [
      { month: '2019-03', value: 100, count: 1 },
      { month: '2020-12', value: 900, count: 3 },
      { month: '2020-11', value: 50, count: 1 },
    ]
    wrap(
      <MonthsGrid
        months={months}
        cutoff="2020-11"
        lastYear={2020}
        picked={null}
        period={{ kind: 'recent', from: '2019-12', through: '2020-11' }}
        caption="Pe ani și luni"
        yearLink={(year) => ({ perioada: year })}
        yearHint={(year) => `anul ${year}`}
      />,
    )
    const grid = screen.getByRole('table', { name: 'Pe ani și luni' })
    const cells = within(grid).getAllByRole('button')
    expect(cells).toHaveLength(36)
    expect(cells.filter((cell) => cell.tabIndex === 0).map((cell) => cell.getAttribute('aria-label'))).toEqual(['martie 2019: 100 lei'])
    expect(within(grid).getByRole('button', { name: 'decembrie 2020: date incomplete' })).toBeInTheDocument()
    expect(within(grid).getAllByRole('link').map((link) => link.getAttribute('data-search'))).toEqual(['{"perioada":2020}', '{"perioada":2019}'])
  })
})
