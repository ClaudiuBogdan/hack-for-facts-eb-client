import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  ChallengeEntitySubordinatesSection,
  type ChallengeEntitySubordinateCardItem,
} from './challenge-entity-subordinates-section'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search, ...props }: any) => {
    const href =
      typeof to === 'string' && params?.cui
        ? to.replace('$cui', encodeURIComponent(params.cui))
        : to ?? '#'
    return (
      <a
        href={href}
        data-search={search ? JSON.stringify(search) : undefined}
        {...props}
      >
        {children}
      </a>
    )
  },
}))

const normalizationOptions = {
  normalization: 'total' as const,
  currency: 'RON' as const,
}

const sampleItems: ChallengeEntitySubordinateCardItem[] = [
  {
    entityCui: '111',
    entityName: 'Scoala Nr 1',
    entityTypeLabel: 'Scoala',
    totalSpending: 500_000,
    entitySearch: { year: 2025 },
  },
  {
    entityCui: '222',
    entityName: 'Biblioteca Judeteana',
    entityTypeLabel: 'Institutie culturala',
    totalSpending: 300_000,
    entitySearch: { year: 2025 },
  },
]

describe('ChallengeEntitySubordinatesSection', () => {
  it('shows unavailable population as N/A and preserves a real zero', () => {
    render(<ChallengeEntitySubordinatesSection locale="en"
      items={[{...sampleItems[0]!,totalSpending:null},{...sampleItems[1]!,totalSpending:0}]}
      totalResultsCount={2} isLoading={false} isError={false} onRetry={vi.fn()}
      normalizationOptions={{normalization:'per_capita',currency:'RON'}} />)
    expect(screen.getByRole('link',{name:/Scoala Nr 1/})).toHaveTextContent('N/A')
    expect(screen.getByRole('link',{name:/Biblioteca Judeteana/})).not.toHaveTextContent('N/A')
    expect(screen.getByRole('link',{name:/Biblioteca Judeteana/})).toHaveTextContent('0')
  })

  it('formats spending as money with its real unit, never as the chart\'s growth %', () => {
    render(<ChallengeEntitySubordinatesSection locale="en"
      items={[sampleItems[0]!]}
      totalResultsCount={1} isLoading={false} isError={false} onRetry={vi.fn()}
      normalizationOptions={{ ...normalizationOptions, inflation_adjusted: true, show_period_growth: true }}
      realBaseYear={2025} />)
    const row = screen.getByRole('link', { name: /Scoala Nr 1/ })
    expect(row).toHaveTextContent(/RON.*\(real 2025\)/)
    expect(row).not.toHaveTextContent('%')
  })

  it('renders the title and description in Romanian', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={sampleItems}
        totalResultsCount={2}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
      />,
    )

    expect(screen.getByText('Instituții subordonate')).toBeInTheDocument()
    expect(
      screen.getByText(/Am ordonat instituțiile după cheltuielile raportate/),
    ).toBeInTheDocument()
  })

  it('says "entity", not "city hall", for a ministry or a hospital', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        subject="entity"
        items={sampleItems}
        totalResultsCount={2}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
      />,
    )

    expect(screen.getByText(/raportate prin această entitate/)).toBeInTheDocument()
    expect(screen.queryByText(/primări/)).toBeNull()
  })

  it('renders the title in English', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="en"
        items={sampleItems}
        totalResultsCount={2}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
      />,
    )

    expect(screen.getByText('Subordinate institutions')).toBeInTheDocument()
  })

  it('renders subordinate items as links', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={sampleItems}
        totalResultsCount={2}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
      />,
    )

    expect(screen.getByText('Scoala Nr 1')).toBeInTheDocument()
    expect(screen.getByText('Biblioteca Judeteana')).toBeInTheDocument()
    expect(screen.getByText('Scoala')).toBeInTheDocument()
    expect(screen.getByText('Institutie culturala')).toBeInTheDocument()
  })

  it('shows the summary count badge', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={sampleItems}
        totalResultsCount={10}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
      />,
    )

    expect(screen.getByText('Top 2 din 10')).toBeInTheDocument()
  })

  it('renders loading skeletons when isLoading is true', () => {
    const { container } = render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={[]}
        totalResultsCount={0}
        isLoading
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
      />,
    )

    const skeletons = container.querySelectorAll('[class*="animate-pulse"], [data-slot="skeleton"]')
    expect(skeletons.length).toBeGreaterThan(0)
  })

  it('renders the error state with a retry button', () => {
    const onRetry = vi.fn()

    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={[]}
        totalResultsCount={0}
        isLoading={false}
        isError
        onRetry={onRetry}
        normalizationOptions={normalizationOptions}
      />,
    )

    expect(
      screen.getByText('Nu am putut încărca instituțiile subordonate pentru această perioadă.'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Try again/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('renders the empty state for spending kind', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={[]}
        totalResultsCount={0}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
        emptyStateKind="spending"
      />,
    )

    expect(
      screen.getByText('Nu am găsit cheltuieli raportate pentru instituțiile subordonate în perioada selectată.'),
    ).toBeInTheDocument()
  })

  it('renders the empty state for children kind', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={[]}
        totalResultsCount={0}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
        emptyStateKind="children"
      />,
    )

    expect(
      screen.getByText('Nu există instituții subordonate conectate acestei primării în datele disponibile.'),
    ).toBeInTheDocument()
  })

  it('renders the show-all link when showAllSearch is provided', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={sampleItems}
        totalResultsCount={2}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
        showAllSearch={{ year: 2025 }}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Vezi toate instituțiile' }),
    ).toBeInTheDocument()
  })

  it('renders the parent main creditor variant without spending totals', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="en"
        items={[
          {
            entityCui: '999',
            entityName: 'City Hall Sibiu',
            entityTypeLabel: 'Main budget creditor',
            entitySearch: { year: 2025 },
          },
        ]}
        totalResultsCount={1}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
        variant="parent-main-creditors"
      />,
    )

    expect(screen.getByText('Parent main creditor')).toBeInTheDocument()
    expect(screen.getByText('1 creditor')).toBeInTheDocument()
    expect(screen.getByText('City Hall Sibiu')).toBeInTheDocument()
    expect(screen.getByText('Main budget creditor')).toBeInTheDocument()
    expect(screen.queryByText('Total spending')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', {
        name: 'View institutions under this creditor',
      }),
    ).not.toBeInTheDocument()
  })

  it('uses a custom description when provided', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="ro"
        items={sampleItems}
        totalResultsCount={2}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
        description="Custom description text"
      />,
    )

    expect(screen.getByText('Custom description text')).toBeInTheDocument()
  })

  it('renders parent main creditor variant without spending or sibling links', () => {
    render(
      <ChallengeEntitySubordinatesSection
        locale="en"
        items={[
          {
            entityCui: '4305857',
            entityName: 'Municipiul Cluj-Napoca',
            entityTypeLabel: 'Main budget creditor',
            entitySearch: {
              year: 2025,
              report_type: 'PRINCIPAL_AGGREGATED',
            },
          },
        ]}
        totalResultsCount={1}
        isLoading={false}
        isError={false}
        onRetry={vi.fn()}
        normalizationOptions={normalizationOptions}
        variant="parent-main-creditors"
      />,
    )

    const parentLink = screen.getByRole('link', {
      name: /Municipiul Cluj-Napoca/,
    })

    expect(screen.getByText('Parent main creditor')).toBeInTheDocument()
    expect(screen.getByText('Main budget creditor')).toBeInTheDocument()
    expect(parentLink).toHaveAttribute('href', '/entities/4305857')
    expect(parentLink).toHaveAttribute(
      'data-search',
      expect.stringContaining('"report_type":"PRINCIPAL_AGGREGATED"'),
    )
    expect(screen.queryByText('Total spending')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'View institutions under this creditor' }),
    ).not.toBeInTheDocument()
  })
})
