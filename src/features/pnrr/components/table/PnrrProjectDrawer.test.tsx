import { render, screen, within } from '@testing-library/react'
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

  it.each([
    ['a comparison, with what it can mean', { physicalProgressRatio: 0, financialProgressRatio: 0.1 }, /Payments at 0% doneTechnical progress is 0%, but there are payments\. It can be an advance/],
    ['why a European institution is not compared', { physicalProgressRatio: 0, financialProgressRatio: 0.1, beneficiaryType: 'Instituție financiară europeană' }, /^What is worth checkingContract with a European institution: .* We do not compare it\.$/],
    ['nothing when the figures match none', { physicalProgressRatio: 0.5, financialProgressRatio: 0.5 }, null],
  ])('says under the percentages %s', (_what, figures, text) => {
    const { projects } = processPnrrApiObservations([makeObservation(figures)])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    const section = screen.queryByRole('heading', { name: 'What is worth checking' })?.parentElement
    if (text) expect(section).toHaveTextContent(text)
    else expect(section).toBeUndefined()
  })

  it('gives the official source as a link, without the technical name of the data set', () => {
    const { projects } = processPnrrApiObservations([makeObservation()])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    const section = screen.getByRole('heading', { name: 'Provenance' }).parentElement
    expect(section).toHaveTextContent(/^ProvenanceOpen the official MIPE dashboard$/)
    expect(screen.getByRole('link', { name: 'Open the official MIPE dashboard' })).toHaveAttribute('href', expect.stringMatching(/^https:\/\//))
  })

  it('shows every record that raised a comparison, the largest first, and explains the comparison once', () => {
    const late = { physicalProgressRatio: 0.05, financialProgressRatio: 0.05, endDate: '2025-06-30' }
    const { projects } = processPnrrApiObservations([
      makeObservation({ ...late, sourceObservationId: 'small', euContributionRon: '100', measureCode: 'I9', physicalProgressRatio: 0.28 }),
      makeObservation({ ...late, sourceObservationId: 'large', euContributionRon: '900' }),
    ])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )
    const section = screen.getByRole('heading', { name: 'What is worth checking' }).parentElement

    expect(section).toHaveTextContent(/Done 5%.*\(measure C12-I1\).*Done 28%.*\(measure C12-I9\)$/)
    expect(section?.textContent?.match(/technical progress is below 30%/g)).toHaveLength(1)
  })

  it('dates only what is paid, where a record gives both percentages, and names what is not published', () => {
    const { projects } = processPnrrApiObservations([
      makeObservation({ euContributionRon: '900', physicalProgressRatio: 0.87, financialProgressRatio: null }),
      makeObservation({ sourceObservationId: 'obs-2', euContributionRon: '100', measureCode: 'I9', physicalProgressRatio: 0, financialProgressRatio: 0.1 }),
    ])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getByText('Paid: end of October 2025')).toBeInTheDocument()
    // The largest record has no financial percentage, so no date stands under a bar.
    expect(screen.queryByText('State at the end of October 2025')).not.toBeInTheDocument()
    expect(screen.getByText('Financial percentage not published')).toBeInTheDocument()
    expect(screen.queryByText('Technical percentage not published')).not.toBeInTheDocument()
  })

  it.each([
    ['once, under the heading of the records', 0.1, 1],
    ['nowhere when no record has a financial percentage', null, 0],
  ])('dates what the records say is paid %s', (_what, financialProgressRatio, count) => {
    const { projects } = processPnrrApiObservations([
      makeObservation({ euContributionRon: '900', financialProgressRatio }),
      makeObservation({ sourceObservationId: 'obs-2', euContributionRon: '100', measureCode: 'I9', financialProgressRatio }),
    ])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    const records = screen.getByRole('heading', { name: 'Official records' }).parentElement as HTMLElement
    expect(within(records).queryAllByText('Paid: financial progress, end of October 2025')).toHaveLength(count)
  })

  it('names both percentages when neither is published, with a dash in their place', () => {
    const { projects } = processPnrrApiObservations([makeObservation({ physicalProgressRatio: null, financialProgressRatio: null, status: 'FINALIZAT' })])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    for (const [label, missing] of [
      ['Reported technical progress', 'Technical percentage not published'],
      ['Reported financial progress', 'Financial percentage not published'],
    ] as const) {
      expect(screen.getByText(label).parentElement).toHaveTextContent(`${label}—`)
      expect(screen.getByText(missing)).toBeInTheDocument()
    }
  })

  it('gives beside a comparison the percentages of its own record, not of the largest one', () => {
    const { projects } = processPnrrApiObservations([
      makeObservation({ euContributionRon: '900', physicalProgressRatio: 0.87, financialProgressRatio: 0.8 }),
      makeObservation({ sourceObservationId: 'obs-2', euContributionRon: '100', measureCode: 'I9', physicalProgressRatio: 0, financialProgressRatio: 0.1 }),
    ])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getByRole('heading', { name: 'What is worth checking' }).parentElement).toHaveTextContent(
      /Payments at 0% done.*Done 0%\. Paid 10% at the end of October 2025\..*Paid: end of October 2025for one of the project's 2 records \(measure C12-I9\)$/,
    )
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
