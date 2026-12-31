import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ChallengeCommitmentsExplainer } from './challenge-commitments-explainer'

describe('ChallengeCommitmentsExplainer', () => {
  it('renders the aggregated primary copy in Romanian', () => {
    render(
      <ChallengeCommitmentsExplainer
        locale="ro"
        subject="city-hall"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
        isPerCapita={false}
      />,
    )

    expect(
      screen.getByText(/Această pagină arată angajamentele bugetare agregate/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Citește mai mult' }),
    ).toHaveAttribute('aria-expanded', 'false')
  })

  it('renders the detailed primary copy in Romanian', () => {
    render(
      <ChallengeCommitmentsExplainer
        locale="ro"
        subject="city-hall"
        reportType="DETAILED"
        inflationAdjusted={false}
        isPerCapita={false}
      />,
    )

    expect(
      screen.getByText(/Această pagină arată doar angajamentele bugetare raportate direct/),
    ).toBeInTheDocument()
  })

  it.each([
    ['ro', 'SECONDARY_AGGREGATED', /agregate la nivel de ordonator secundar\. .*instituțiile finanțate prin ea\./, /ordonator(ul)? principal/],
    ['ro', 'DETAILED', /Instituțiile finanțate prin ea nu sunt incluse\./, /ordonator(ul)? principal/],
    ['en', 'SECONDARY_AGGREGATED', /at the secondary-creditor level\. .*the institutions financed through it\./, /main creditor/],
    ['en', 'DETAILED', /Institutions financed through it are not included\./, /main creditor/],
  ] as const)('never speaks of a main creditor to a secondary one (%s, %s)', (locale, reportType, words, wrong) => {
    const { container } = render(<ChallengeCommitmentsExplainer locale={locale} subject="secondary-creditor" reportType={reportType} inflationAdjusted={false} isPerCapita={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Citește mai mult|Read more/ }))
    expect(container).toHaveTextContent(words)
    expect(container).not.toHaveTextContent(wrong)
  })

  it('renders in English', () => {
    render(
      <ChallengeCommitmentsExplainer
        locale="en"
        subject="city-hall"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
        isPerCapita={false}
      />,
    )

    expect(
      screen.getByText(/This page shows budget commitments aggregated/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Read more' }),
    ).toBeInTheDocument()
  })

  it.each([
    ['ro', 'PRINCIPAL_AGGREGATED', /Totalurile includ atât angajamentele raportate direct de entitate, cât și instituțiile finanțate/],
    ['ro', 'DETAILED', /raportate direct de această entitate\./],
    ['en', 'PRINCIPAL_AGGREGATED', /both the commitments reported directly by the entity and the institutions financed/],
    ['en', 'DETAILED', /reported directly by this entity\./],
  ] as const)('calls only a city hall a city hall (%s, %s)', (locale, reportType, words) => {
    const page = (subject: 'city-hall' | 'entity') => (
      <ChallengeCommitmentsExplainer locale={locale} subject={subject} reportType={reportType} inflationAdjusted={false} isPerCapita={false} />
    )
    const { container, rerender } = render(page('entity'))
    expect(container).toHaveTextContent(words)
    expect(container).not.toHaveTextContent(/primări|city hall/)
    rerender(page('city-hall'))
    expect(container).toHaveTextContent(/primări|city hall/)
  })

  it('appends the per-capita suffix', () => {
    render(
      <ChallengeCommitmentsExplainer
        locale="ro"
        subject="city-hall"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
        isPerCapita
      />,
    )

    expect(
      screen.getByText(/Valorile sunt afișate per capita/),
    ).toBeInTheDocument()
  })

  it('appends the inflation-adjusted suffix', () => {
    render(
      <ChallengeCommitmentsExplainer
        locale="ro"
        subject="city-hall"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted
        isPerCapita={false}
      />,
    )

    expect(
      screen.getByText(/Sumele sunt ajustate la inflație/),
    ).toBeInTheDocument()
  })

  it('appends both per-capita and inflation suffixes', () => {
    render(
      <ChallengeCommitmentsExplainer
        locale="ro"
        subject="city-hall"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted
        isPerCapita
      />,
    )

    expect(
      screen.getByText(/Valorile sunt afișate per capita.*Sumele sunt ajustate la inflație/),
    ).toBeInTheDocument()
  })

  it('expands to show expanded copy and collapses again', () => {
    render(
      <ChallengeCommitmentsExplainer
        locale="ro"
        subject="city-hall"
        reportType="PRINCIPAL_AGGREGATED"
        inflationAdjusted={false}
        isPerCapita={false}
      />,
    )

    const toggleButton = screen.getByRole('button', { name: 'Citește mai mult' })

    expect(
      screen.queryByText(/Creditele bugetare reprezintă limita maximă/),
    ).not.toBeInTheDocument()

    fireEvent.click(toggleButton)

    expect(toggleButton).toHaveAttribute('aria-expanded', 'true')
    expect(toggleButton).toHaveTextContent('Arată mai puțin')
    expect(
      screen.getByText(/Creditele bugetare reprezintă limita maximă/),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Diferența dintre angajamente și plăți/),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Creditele bugetare sunt anuale/),
    ).toBeInTheDocument()

    fireEvent.click(toggleButton)

    expect(toggleButton).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.queryByText(/Creditele bugetare reprezintă limita maximă/),
    ).not.toBeInTheDocument()
  })
})
