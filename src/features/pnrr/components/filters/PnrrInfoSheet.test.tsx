import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PnrrInfoSheet } from './PnrrInfoSheet'

const EXCEPTION = /progres_tehnic_proiecte, cu o singură excepție, explicată în josul paginii\./

function openListedValue(leavesOutRepeatedContract: boolean) {
  render(<PnrrInfoSheet open onOpenChange={() => {}} leavesOutRepeatedContract={leavesOutRepeatedContract} />)
  fireEvent.click(screen.getByRole('button', { name: 'Listed / contracted value' }))
}

describe('PnrrInfoSheet', () => {
  it('names the exception to the listed value while a row is left out of the totals', () => {
    openListedValue(true)
    expect(screen.getByText(EXCEPTION)).toBeInTheDocument()
  })

  it('explains no check that never runs on the list', () => {
    render(<PnrrInfoSheet open onOpenChange={() => {}} />)

    expect(screen.getByText('Financial-technical gap')).toBeInTheDocument()
    expect(screen.queryByText('Possible duplicates with different data')).not.toBeInTheDocument()
  })

  it('names no exception when every row counts', () => {
    openListedValue(false)
    expect(screen.getByText(/progres_tehnic_proiecte\. Această sumă/)).toBeInTheDocument()
    expect(screen.queryByText(EXCEPTION)).not.toBeInTheDocument()
  })

  it('promises no check for duplicates', () => {
    render(<PnrrInfoSheet open onOpenChange={() => {}} leavesOutRepeatedContract={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Missing data' }))
    expect(screen.getByText(/does not automatically mean nothing was paid\.$/)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/duplicate/i)
  })

  it('says of the payments only what a source confirms', () => {
    render(<PnrrInfoSheet open onOpenChange={() => {}} leavesOutRepeatedContract={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Amounts received and payments' }))
    expect(screen.getByText(/^Receipts are funds Romania received from the EU\. These totals cover Romania/)).toBeInTheDocument()
  })
})
