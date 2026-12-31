import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { processPnrrApiObservations } from '../../lib/data-transform'
import { makeObservation } from '../../lib/pnrr-api-snapshot.fixture'
import { PnrrCurrencyProvider } from '../../lib/PnrrCurrencyProvider'
import { PnrrProjectDrawer } from './PnrrProjectDrawer'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('../PnrrEntityShortcutLinks', () => ({ PnrrEntityShortcutLinks: () => null }))

const MARK = 'Not in the total: it repeats the same contract.'

describe('PnrrProjectDrawer', () => {
  it.each([
    ['C16', 'R1', /^C16-R1 · R1\. Crearea unui cadru juridic/, 'Reform'],
    ['C12', 'I4', /^C12-I4 · Investiția 4\. Modernizarea asistenței medicale de urgență$/, 'Investment'],
    ['C4', 'I5', /^C4-I5$/, null],
  ])('names the measure of a project, or shows its code alone (%s-%s)', (componentCode, measureCode, line, kind) => {
    const { projects } = processPnrrApiObservations([makeObservation({ componentCode, measureCode })])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getAllByText(line)).not.toHaveLength(0)
    if (kind) expect(screen.getByText(kind)).toBeInTheDocument()
    else expect(screen.queryByText('Investment')).not.toBeInTheDocument()
  })

  it.each([
    ['C7-I17', 'Possible duplicate: also listed under measure C7-I17, with the same title and amounts. Both are counted.'],
    [undefined, null],
  ])('says under which other measure a project is listed too (%s)', (possibleDuplicateMeasure, text) => {
    const { projects } = processPnrrApiObservations([makeObservation()])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={{ ...projects[0], possibleDuplicateMeasure }} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    if (text) expect(screen.getByText(text)).toBeInTheDocument()
    else expect(screen.queryByText(/Possible duplicate/)).not.toBeInTheDocument()
  })

  it('names every funding source of a project whose records differ', () => {
    const { projects } = processPnrrApiObservations([
      makeObservation({ financingSource: 'grant', euContributionRon: '900000.00' }),
      makeObservation({ sourceObservationId: 'obs-loan', financingSource: 'loan', euContributionRon: '1000.00' }),
    ])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getByText('Grant · Loan')).toBeInTheDocument()
  })

  it('marks the record left out of the total, under its published amount, and no other', () => {
    const { projects } = processPnrrApiObservations([
      { ...makeObservation({ sourceObservationId: 'obs-repeat', euContributionRon: '250000.00' }), repeatsObservationId: 'obs-1' },
      makeObservation(),
    ])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getAllByText(MARK)).toHaveLength(1)
    expect(screen.getByText(MARK).previousElementSibling).toHaveTextContent(/250,000/)
  })
})
