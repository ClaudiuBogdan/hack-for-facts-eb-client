import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ChallengeEntityAnalysisExplainer } from './challenge-entity-analysis-explainer'

describe('ChallengeEntityAnalysisExplainer', () => {
  it('renders the aggregated primary copy in Romanian', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
      />,
    )

    expect(
      screen.getByText(/Datele din această pagină vin din execuții bugetare agregate/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Citește mai mult' }),
    ).toHaveAttribute('aria-expanded', 'false')
  })

  it('renders the detailed primary copy in Romanian', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="DETAILED"
        inflationAdjusted={false}
      />,
    )

    expect(
      screen.getByText(/Datele din această pagină arată doar execuțiile raportate direct/),
    ).toBeInTheDocument()
  })

  it('renders generic entity copy in Romanian', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
        copyVariant="entity"
      />,
    )

    expect(
      screen.getByText(/execuțiile raportate direct de entitate/),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/finanțele primăriei/),
    ).not.toBeInTheDocument()
  })

  it.each([
    ['ro', 'SECONDARY_AGGREGATED', /agregate la nivel de ordonator secundar de credite\. .*instituțiile finanțate prin ea\./, /ordonator(ul)? principal/],
    ['ro', 'DETAILED', /Instituțiile finanțate prin ea nu sunt incluse\./, /ordonator(ul)? principal/],
    ['en', 'SECONDARY_AGGREGATED', /at the secondary-creditor level\. .*the institutions financed through it\./, /main creditor/],
    ['en', 'DETAILED', /Institutions financed through it are not included\./, /main creditor/],
  ] as const)('never speaks of a main creditor to a secondary one (%s, %s)', (locale, reportType, words, wrong) => {
    const { container } = render(<ChallengeEntityAnalysisExplainer locale={locale} reportType={reportType} inflationAdjusted={false} copyVariant="secondary-creditor" />)
    fireEvent.click(screen.getByRole('button', { name: /Citește mai mult|Read more/ }))
    expect(container).toHaveTextContent(words)
    expect(container).not.toHaveTextContent(wrong)
  })

  it('renders generic detailed entity copy in English', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="en"
        reportType="DETAILED"
        inflationAdjusted={false}
        copyVariant="entity"
      />,
    )

    expect(
      screen.getByText(/reported directly by this entity/),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/directly by the city hall/),
    ).not.toBeInTheDocument()
  })

  it('renders the aggregated primary copy in English', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="en"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
      />,
    )

    expect(
      screen.getByText(/This page uses aggregate execution data/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Read more' }),
    ).toBeInTheDocument()
  })

  it('warns once, with the base year, when the amounts are real, and switches to nominal', () => {
    const onShowNominal = vi.fn()
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted
        realBaseYear={2025}
        onShowNominal={onShowNominal}
      />,
    )

    const warning = screen.getByTestId('real-values-warning')
    expect(warning).toHaveTextContent('Sumele sunt în termeni reali (prețuri 2025), ajustate cu inflația.')
    // The paragraph no longer repeats it.
    expect(screen.queryByText(/Sumele sunt ajustate la inflație/)).not.toBeInTheDocument()
    fireEvent.click(within(warning).getByRole('button', { name: 'Arată valorile nominale' }))
    expect(onShowNominal).toHaveBeenCalledOnce()
  })

  it('names no year it does not know, and offers no switch a route forbids', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted
      />,
    )

    expect(screen.getByTestId('real-values-warning')).toHaveTextContent('Sumele sunt în termeni reali, ajustate cu inflația.')
    expect(screen.queryByRole('button', { name: 'Arată valorile nominale' })).not.toBeInTheDocument()
  })

  it('claims no real values for a year with no price index yet', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted
        realBaseYear={2025}
        notAdjustedYear={2026}
        onShowNominal={vi.fn()}
      />,
    )

    expect(screen.getByTestId('real-values-warning')).toHaveTextContent(
      '2026 nu este ajustat la inflație: indicele pentru 2026 nu este publicat încă.',
    )
    expect(screen.queryByText(/termeni reali/)).not.toBeInTheDocument()
  })

  it('shows no warning for nominal amounts', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
        realBaseYear={2025}
        onShowNominal={vi.fn()}
      />,
    )

    expect(screen.queryByTestId('real-values-warning')).not.toBeInTheDocument()
    expect(screen.queryByText(/termeni reali|ajustate la inflație/)).not.toBeInTheDocument()
  })

  it('expands to show secondary copy and collapses again', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
      />,
    )

    const toggleButton = screen.getByRole('button', { name: 'Citește mai mult' })
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false')

    expect(
      screen.queryByText(/Sumele pot fi mai mari decât aparatul propriu/),
    ).not.toBeInTheDocument()

    fireEvent.click(toggleButton)

    expect(toggleButton).toHaveAttribute('aria-expanded', 'true')
    expect(toggleButton).toHaveTextContent('Arată mai puțin')
    expect(
      screen.getByText(/Sumele pot fi mai mari decât aparatul propriu/),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/această vedere este utilă/),
    ).toBeInTheDocument()

    fireEvent.click(toggleButton)

    expect(toggleButton).toHaveAttribute('aria-expanded', 'false')
    expect(toggleButton).toHaveTextContent('Citește mai mult')
    expect(
      screen.queryByText(/Sumele pot fi mai mari decât aparatul propriu/),
    ).not.toBeInTheDocument()
  })

  it('shows the inflation context paragraph in expanded mode when inflation is on', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Citește mai mult' }))

    expect(
      screen.getByText(/Ajustarea la inflație folosește indicele prețurilor/),
    ).toBeInTheDocument()
  })

  it('does not show the inflation context paragraph when inflation is off', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Citește mai mult' }))

    expect(
      screen.queryByText(/Ajustarea la inflație folosește indicele prețurilor/),
    ).not.toBeInTheDocument()
  })
})

describe('ChallengeEntityAnalysisExplainer switch lines', () => {
  it('shows the report line in place of the primary paragraph, which moves behind „Citește mai mult"', () => {
    render(
      <ChallengeEntityAnalysisExplainer
        locale="ro"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
        reportLine={<p>Report line</p>}
        transfersLine={<p>Transfers line</p>}
        transfersDetail={<p>Transfers detail</p>}
      />,
    )

    expect(screen.getByText('Report line')).toBeInTheDocument()
    expect(screen.getByText('Transfers line')).toBeInTheDocument()
    expect(screen.queryByText(/Datele din această pagină vin din execuții bugetare agregate/)).not.toBeInTheDocument()
    expect(screen.queryByText('Transfers detail')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Citește mai mult' }))

    expect(screen.getByText(/Datele din această pagină vin din execuții bugetare agregate/)).toBeInTheDocument()
    expect(screen.getByText('Transfers detail')).toBeInTheDocument()
  })

  it('keeps the primary paragraph first when only the transfers line is shown', () => {
    render(
      <ChallengeEntityAnalysisExplainer locale="ro" reportType="DETAILED" inflationAdjusted={false} transfersLine={<p>Transfers line</p>} />,
    )

    expect(screen.getByText(/Datele din această pagină arată doar execuțiile raportate direct/)).toBeInTheDocument()
    expect(screen.getByText('Transfers line')).toBeInTheDocument()
  })
})
