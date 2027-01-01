import { render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it } from 'vitest'
import { PnrrListDateContext } from '../../lib/pnrr-release-context'
import { PnrrInfoSheet } from './PnrrInfoSheet'

const TOTALS = { approved: 20_110_000_000, received: 13_270_000_000, paid: 14_940_000_000 }
const LIST = { projectCount: 21_710, recordCount: 24_891, valueParts: { eu: 106.34, national: 6.5, vat: 18.32, notCovered: 17.53 } }

const open = (props: Partial<ComponentProps<typeof PnrrInfoSheet>>, listDate: string | null = '2026-10-15') => {
  render(
    <PnrrListDateContext value={listDate}>
      <PnrrInfoSheet open onOpenChange={() => {}} {...props} />
    </PnrrListDateContext>,
  )
  return screen.getByRole('dialog')
}

describe('PnrrInfoSheet', () => {
  it("takes every figure from the release: the three totals, the list and what its value is made of", () => {
    const dialog = open({ totals: TOTALS, list: LIST })

    expect(dialog).toHaveTextContent('Approved budget20.11 bn €Received from the EU13.27 bn €Payments reported14.94 bn €')
    expect(dialog).toHaveTextContent(/The list has 24.891 records for 21.710 projects\./)
    expect(within(dialog).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'EU funding 72%',
      'Romanian public money 4%',
      'VAT 12%',
      'Costs not covered by the programme 12%',
    ])
  })

  it('answers without figures while they are not known, and explains no difference it does not show', () => {
    const dialog = open({ totals: { ...TOTALS, paid: null } }, null)

    expect(dialog).toHaveTextContent('Payments reported—')
    expect(dialog).not.toHaveTextContent(/The list has|list of|In the whole list|payments are higher/)
    expect(within(dialog).getByRole('heading', { name: 'What is a project?' })).toBeInTheDocument()
  })

  it('dates the payments with every list, also a newer one', () => {
    expect(open({}, '2027-02-01')).toHaveTextContent('what had been paid by the end of October 2025.')
  })
})
