import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { computeAggregates } from '../lib/data-transform'
import { PnrrCurrencyProvider } from '../lib/PnrrCurrencyProvider'
import { PnrrOverviewDetails } from './pnrr-headlines'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search }: { readonly children: ReactNode; readonly to: string; readonly search: (previous: object) => object }) => (
    <a href={`${to}?${JSON.stringify(search({ view: 'map', currency: 'USD', panel: 'map-county', panelCountyCode: 'B' }))}`}>{children}</a>
  ),
}))

const REPEATED_CONTRACT = {
  engagementId: '3239556054',
  projectId: 'key:project-a7',
  totalValueRon: 7_064_254_626.16,
  vatValueRon: 1_119_214_525.65,
  countedRon: 5_323_694_540.96,
  leftOutRon: 2_026_586_800,
}

function openDetails(repeatedContract: typeof REPEATED_CONTRACT | null) {
  render(
    <PnrrCurrencyProvider currency="EUR" rates={null}>
      <PnrrOverviewDetails stats={{ ...computeAggregates([]), repeatedContract }} filtered={false} />
    </PnrrCurrencyProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: /Project data details/ }))
}

describe('PnrrOverviewDetails', () => {
  it('explains the contract counted once, in lei whatever the page currency, with a link to the panel that shows both rows', () => {
    openDetails(REPEATED_CONTRACT)

    expect(screen.getByRole('heading', { name: 'One contract counted once' }).nextElementSibling).toHaveTextContent(
      'The A7 motorway, Bacău–Pașcani section, is on the MIPE list in two rows, each with the value of the whole contract: RON 7.06 billion, with the same VAT, RON 1,119,214,525.65. We count it once, with the row updated more recently: RON 5.32 billion in EU funding. The other row, with RON 2.03 billion, is left out of the totals. Check it in project 3239556054.',
    )
    const [path, search] = screen.getByRole('link', { name: '3239556054' }).getAttribute('href')!.split('?')
    expect(path).toBe('/pnrr')
    // On the overview, which the address does not name, with the reader's currency.
    expect(JSON.parse(search)).toEqual({ currency: 'USD', panel: 'project', panelProjectId: 'key:project-a7' })
  })

  it('says nothing about it when no row is left out', () => {
    openDetails(null)
    expect(screen.queryByText('One contract counted once')).not.toBeInTheDocument()
  })
})
