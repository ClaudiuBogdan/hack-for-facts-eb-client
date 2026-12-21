import { renderToStaticMarkup } from 'react-dom/server'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ReportTypeLine, TransfersDetail, TransfersLine } from './entity-transfers-lines'

const money = (value: number) => `${(value / 1e6).toFixed(2)} mil. RON`
const totals = { expenses: 10_220_280_000, expenseTransfers: 853_550_000, currentTransfers: 644_260_000, capitalTransfers: 209_290_000, income: 10_297_890_000, incomeTransfers: 0 }

describe('TransfersLine', () => {
  it('says the amount and share included, and offers to exclude them', () => {
    const onExcludedChange = vi.fn()
    render(<TransfersLine totals={totals} excluded={false} onExcludedChange={onExcludedChange} periodLabel="2025" money={money} />)
    const line = screen.getByTestId('explainer-transfers-line')
    expect(line).toHaveTextContent(/^Cheltuielile includ 853\.55 mil\. RON transferuri către alte bugete \(8[.,]4%\)\. Exclude transferurile$/)
    fireEvent.click(screen.getByRole('button', { name: 'Exclude transferurile' }))
    expect(onExcludedChange).toHaveBeenCalledWith(true)
  })

  it('says what was left out and that the balance stays whole, with the way back', () => {
    const onExcludedChange = vi.fn()
    render(<TransfersLine totals={totals} excluded onExcludedChange={onExcludedChange} periodLabel="2025" money={money} />)
    expect(screen.getByTestId('explainer-transfers-line')).toHaveTextContent(
      'Cheltuielile sunt arătate fără cele 853.55 mil. RON transferuri către alte bugete. Soldul rămâne pe cifrele întregi.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Include transferurile' }))
    expect(onExcludedChange).toHaveBeenCalledWith(false)
  })

  it('offers nothing to exclude at zero', () => {
    render(<TransfersLine totals={{ ...totals, expenseTransfers: 0, currentTransfers: 0, capitalTransfers: 0 }} excluded={false} onExcludedChange={vi.fn()} periodLabel="2025" money={money} />)
    expect(screen.getByTestId('explainer-transfers-line')).toHaveTextContent('În 2025, cheltuielile nu includ transferuri către alte bugete, așa că nu e nimic de exclus.')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('keeps the way back when transfers are left out and there are none', () => {
    const onExcludedChange = vi.fn()
    render(<TransfersLine totals={{ ...totals, expenseTransfers: 0, currentTransfers: 0, capitalTransfers: 0 }} excluded onExcludedChange={onExcludedChange} periodLabel="2025" money={money} />)
    fireEvent.click(screen.getByRole('button', { name: 'Include transferurile' }))
    expect(onExcludedChange).toHaveBeenCalledWith(false)
  })

  it('says the transfers are not available, with the way back, only while they are left out', () => {
    const { container } = render(<TransfersLine totals="unavailable" excluded={false} onExcludedChange={vi.fn()} periodLabel="2025" money={money} />)
    expect(container).toBeEmptyDOMElement()
    render(<TransfersLine totals="unavailable" excluded onExcludedChange={vi.fn()} periodLabel="2025" money={money} />)
    expect(screen.getByTestId('explainer-transfers-line')).toHaveTextContent('Transferurile nu sunt disponibile pentru aceste date.')
    expect(screen.getByRole('button', { name: 'Include transferurile' })).toBeInTheDocument()
  })

  it.each([true, false])('waits for the transfer rows before claiming an amount (excluded=%s)', (excluded) => {
    render(<TransfersLine totals="loading" excluded={excluded} onExcludedChange={vi.fn()} periodLabel="2025" money={money} />)
    const line = screen.getByTestId('explainer-transfers-line')
    expect(line).toHaveTextContent(/^Transferuri către alte bugete$/u)
    expect(line).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('ReportTypeLine', () => {
  it.each([
    [true, false, 'Totalurile includ primăria și instituțiile pe care le finanțează.', 'Arată doar primăria'],
    [false, false, 'Totalurile includ instituția și instituțiile pe care le finanțează.', 'Arată doar instituția'],
    [true, true, 'Totalurile arată doar primăria.', 'Include instituțiile finanțate'],
    [false, true, 'Totalurile arată doar instituția.', 'Include instituțiile finanțate'],
  ] as const)('server-renders only the known scope while loading (cityHall=%s, detailed=%s)', (cityHall, detailed, scope, action) => {
    const node = document.createElement('div')
    node.innerHTML = renderToStaticMarkup(<ReportTypeLine cityHall={cityHall} detailed={detailed} otherExpenses={{ kind: 'loading' }} onSelect={vi.fn()} money={money} />)
    const line = node.querySelector('[data-testid="explainer-report-line"]')
    expect(line).toHaveAttribute('aria-busy', 'true')
    expect(line?.textContent?.replace(/\s+/gu, ' ')).toBe(`${scope} ${action}`)
    expect(line?.querySelector('button')?.textContent).toBe(action)
  })

  it.each([true, false])('prints a reported zero once ready (detailed=%s)', (detailed) => {
    render(<ReportTypeLine cityHall detailed={detailed} otherExpenses={{ kind: 'ready', value: 0 }} onSelect={vi.fn()} money={money} />)
    const line = screen.getByTestId('explainer-report-line')
    expect(line).not.toHaveAttribute('aria-busy')
    expect(line).toHaveTextContent(detailed ? 'cheltuielile sunt 0.00 mil. RON.' : 'Doar primăria a cheltuit 0.00 mil. RON.')
  })

  it('on the aggregate report names the city hall alone and switches to it', () => {
    const onSelect = vi.fn()
    render(<ReportTypeLine cityHall detailed={false} otherExpenses={{ kind: 'ready', value: 5_849_400_000 }} onSelect={onSelect} money={money} />)
    expect(screen.getByTestId('explainer-report-line')).toHaveTextContent(
      'Totalurile includ primăria și instituțiile pe care le finanțează. Doar primăria a cheltuit 5849.40 mil. RON.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Arată doar primăria' }))
    expect(onSelect).toHaveBeenCalled()
  })

  it('on the detailed report names the total with the funded institutions and switches back', () => {
    render(<ReportTypeLine cityHall={false} detailed otherExpenses={{ kind: 'ready', value: 10_220_280_000 }} onSelect={vi.fn()} money={money} />)
    expect(screen.getByTestId('explainer-report-line')).toHaveTextContent(
      'Totalurile arată doar instituția. Cu instituțiile pe care le finanțează, cheltuielile sunt 10220.28 mil. RON.',
    )
    expect(screen.getByRole('button', { name: 'Include instituțiile finanțate' })).toBeInTheDocument()
  })

  it('keeps the switch and drops the figure when the other report could not be read', () => {
    render(<ReportTypeLine cityHall detailed={false} otherExpenses={{ kind: 'unknown' }} onSelect={vi.fn()} money={money} />)
    const line = screen.getByTestId('explainer-report-line')
    expect(line).toHaveTextContent('Totalurile includ primăria și instituțiile pe care le finanțează.')
    expect(line).not.toHaveTextContent('a cheltuit')
    expect(screen.getByRole('button', { name: 'Arată doar primăria' })).toBeInTheDocument()
  })
})

describe('TransfersDetail', () => {
  it('splits the transfers, says no recipient is named, and why the balance stays whole', () => {
    render(<TransfersDetail totals={totals} filtered="931.16 mil. RON" whole="77.61 mil. RON" money={money} />)
    const text = screen.getByTestId('explainer-transfers-detail').textContent
    expect(text).toContain('51.01 (curente, 644.26 mil. RON)')
    expect(text).toContain('51.02 (de capital, 209.29 mil. RON)')
    expect(text).toContain('Datele nu spun cine îi primește.')
    expect(text).toContain('ar da 931.16 mil. RON în loc de 77.61 mil. RON')
  })
})
