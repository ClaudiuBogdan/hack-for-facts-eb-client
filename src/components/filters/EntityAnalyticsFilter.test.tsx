/**
 * EntityAnalyticsFilter Component Tests
 *
 * This file tests the EntityAnalyticsFilter component which provides
 * comprehensive filtering for entity analytics data. The component
 * manages filter state through URL search params via useEntityAnalyticsFilter hook.
 *
 * Pattern: Complex Filter Component Testing
 * - Mock all external dependencies (hooks, i18n)
 * - Test rendering of filter sections
 * - Test filter state management
 * - Test clear/reset functionality
 * - Test exclude filters section
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@/test/test-utils'
import { EntityAnalyticsFilter } from './EntityAnalyticsFilter'
import type { AnalyticsFilterType } from '@/schemas/charts'

// ============================================================================
// MOCKS
// ============================================================================

// Mock Lingui
vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings[0],
}))

// Mock @/lib/utils
vi.mock('@/lib/utils', () => ({
  cn: (...classes: (string | undefined)[]) => classes.filter(Boolean).join(' '),
  getNormalizationUnit: () => 'RON',
}))

// Mock period utils
vi.mock('@/lib/period-utils', () => ({
  getPeriodTags: () => [],
}))

// Mock chart filter utils
vi.mock('@/lib/chart-filter-utils', () => ({
  getEconomicPrefixLabel: (prefix: string) => prefix,
  getFunctionalPrefixLabel: (prefix: string) => prefix,
}))

// Mock user preferences hooks
vi.mock('@/lib/hooks/useUserCurrency', () => ({
  useUserCurrency: () => ['RON', vi.fn()],
}))

vi.mock('@/lib/hooks/useUserInflationAdjusted', () => ({
  useUserInflationAdjusted: () => [false, vi.fn()],
}))

// Mock the main filter hook
const mockSetFilter = vi.fn()
const mockResetFilter = vi.fn()
const mockSetView = vi.fn()
const mockFilter: Partial<AnalyticsFilterType> = {
  account_category: 'ch' as const,
  normalization: 'total',
}

vi.mock('@/hooks/useEntityAnalyticsFilter', () => ({
  useEntityAnalyticsFilter: () => ({
    filter: mockFilter,
    setFilter: mockSetFilter,
    resetFilter: mockResetFilter,
    view: 'table',
    setView: mockSetView,
  }),
}))

// Mock all filter label hooks
vi.mock('@/hooks/filters/useFilterLabels', () => ({
  useEntityLabel: () => ({ map: (id: string) => `Entity ${id}`, add: vi.fn() }),
  useUatLabel: () => ({ map: (id: string) => `UAT ${id}`, add: vi.fn() }),
  useEconomicClassificationLabel: () => ({ map: (id: string) => `EC ${id}`, add: vi.fn() }),
  useFunctionalClassificationLabel: () => ({ map: (id: string) => `FC ${id}`, add: vi.fn() }),
  useBudgetSectorLabel: () => ({ map: (id: string) => `BS ${id}`, add: vi.fn() }),
  useFundingSourceLabel: () => ({ map: (id: string) => `FS ${id}`, add: vi.fn() }),
  useEntityTypeLabel: () => ({ map: (id: string) => `ET ${id}`, add: vi.fn() }),
  useEntityTagLabel: () => ({ map: (id: string) => `Tag ${id}`, add: vi.fn() }),
}))

// Mock filter components to simplify testing
vi.mock('./base-filter/FilterListContainer', () => ({
  FilterListContainer: ({ title, defaultOpen }: { title: string; defaultOpen?: boolean }) => (
    <div data-testid={`filter-list-${title}`} data-open={defaultOpen ? 'true' : 'false'}>{title}</div>
  ),
}))

vi.mock('./base-filter/FilterRangeContainer', () => ({
  FilterRangeContainer: ({ title }: { title: string }) => (
    <div data-testid={`filter-range-${title}`}>{title}</div>
  ),
}))

vi.mock('./base-filter/FilterRadioContainer', () => ({
  FilterRadioContainer: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div data-testid={`filter-radio-${title}`}>
      <span>{title}</span>
      {children}
    </div>
  ),
}))

vi.mock('./base-filter/FilterContainer', () => ({
  FilterContainer: ({ title, children, onClearAll }: { title: string; children: React.ReactNode; onClearAll?: () => void }) => (
    <div data-testid={`filter-container-${title}`}>
      <span>{title}</span>
      <button data-testid={`clear-${title}`} onClick={onClearAll} />
      {children}
    </div>
  ),
}))

vi.mock('./prefix-filter', () => ({
  FilterPrefixContainer: ({ title }: { title: string }) => (
    <div data-testid={`filter-prefix-${title}`}>{title}</div>
  ),
  PrefixFilter: () => <div>Prefix Filter</div>,
}))

vi.mock('./report-type-filter', () => ({
  ReportTypeFilter: () => <div data-testid="report-type-filter">Report Type</div>,
}))

vi.mock('./flags-filter', () => ({
  BooleanFilter: () => <div data-testid="is-uat-filter">Is UAT</div>,
}))

vi.mock('./amount-range-filter', () => ({
  AmountRangeFilter: () => <div data-testid="amount-range-filter">Amount Range</div>,
}))

vi.mock('./period-filter/PeriodFilter', () => ({
  PeriodFilter: () => <div data-testid="period-filter">Period Filter</div>,
}))

vi.mock('./ViewTypeRadioGroup', () => ({
  ViewTypeRadioGroup: ({ onChange, viewOptions }: { value?: string; onChange: (v: string) => void; viewOptions: { id: string; label: string }[] }) => (
    <div data-testid={`view-radio-${viewOptions[0]?.id}`}>
      {viewOptions.map((opt) => (
        <button key={opt.id} data-testid={`view-option-${opt.id}`} onClick={() => onChange(opt.id)}>
          {opt.label}
        </button>
      ))}
    </div>
  ),
}))

vi.mock('@/components/normalization/normalization-mode-select', () => ({
  NormalizationModeSelect: () => <div data-testid="normalization-select">Normalization</div>,
}))

// Mock list components
vi.mock('./entity-filter/EntityList', () => ({
  EntityList: () => <div data-testid="entity-list">Entity List</div>,
}))

vi.mock('./uat-filter/UatList', () => ({
  UatList: () => <div data-testid="uat-list">UAT List</div>,
}))

vi.mock('./county-filter/CountyList', () => ({
  CountyList: () => <div data-testid="county-list">County List</div>,
}))

vi.mock('./entity-type-filter/EntityTypeList', () => ({
  EntityTypeList: () => <div data-testid="entity-type-list">Entity Type List</div>,
}))

vi.mock('./functional-classification-filter', () => ({
  FunctionalClassificationList: () => <div data-testid="fc-list">FC List</div>,
}))

vi.mock('./economic-classification-filter', () => ({
  EconomicClassificationList: () => <div data-testid="ec-list">EC List</div>,
}))

vi.mock('./budget-sector-filter/BudgetSectorFilter', () => ({
  BudgetSectorList: () => <div data-testid="budget-sector-list">Budget Sector List</div>,
}))

vi.mock('./funding-source-filter/FundingSourceFilter', () => ({
  FundingSourceList: () => <div data-testid="funding-source-list">Funding Source List</div>,
}))

vi.mock('./tag-filter', () => ({
  TagList: () => <div data-testid="tag-list">Tag List</div>,
  TagExcludeList: () => <div data-testid="tag-exclude-list">Tag Exclude List</div>,
}))

// ============================================================================
// TESTS
// ============================================================================

describe('EntityAnalyticsFilter', () => {
  it('can put the institutions first and open, so their search is the first thing in the panel (owner, 7 December 2026)', () => {
    render(<EntityAnalyticsFilter entitiesFirst />)
    const entities = screen.getByTestId('filter-list-Entities')
    expect(entities).toHaveAttribute('data-open', 'true')
    // Before every other section: the income/expense choice, the normalization, the period.
    for (const later of [screen.getByText('Revenues/Expenses'), screen.getByTestId('normalization-select'), screen.getByTestId('filter-container-Period')]) {
      expect(entities.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    expect(screen.getAllByTestId('filter-list-Entities')).toHaveLength(1)
  })

  it('keeps the institutions after the period, closed, where the page does not ask otherwise', () => {
    render(<EntityAnalyticsFilter />)
    const entities = screen.getByTestId('filter-list-Entities')
    expect(entities).toHaveAttribute('data-open', 'false')
    expect(screen.getByTestId('filter-container-Period').compareDocumentPosition(entities) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('does not rewrite or discard explicit normalization settings on mount', () => {
    mockFilter.currency = 'EUR'
    mockFilter.inflation_adjusted = true
    mockFilter.normalization = 'per_capita_euro'
    render(<EntityAnalyticsFilter currency="EUR" />)
    expect(mockSetFilter).not.toHaveBeenCalled()
  })

  beforeEach(() => {
    delete mockFilter.currency
    delete mockFilter.inflation_adjusted
    mockFilter.normalization = 'total'
    vi.clearAllMocks()
  })

  describe('rendering', () => {
    it('renders the filter card', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByText('Filters')).toBeInTheDocument()
    })

    it('renders view type selection', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByText('View')).toBeInTheDocument()
      expect(screen.getByTestId('view-radio-table')).toBeInTheDocument()
    })

    it('renders revenues/expenses selection', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByText('Revenues/Expenses')).toBeInTheDocument()
    })

    it('renders normalization selection', () => {
      render(<EntityAnalyticsFilter />)

      // Check for the Normalization heading
      const normalizationHeadings = screen.getAllByText('Normalization')
      expect(normalizationHeadings.length).toBeGreaterThan(0)
      expect(screen.getByTestId('normalization-select')).toBeInTheDocument()
    })
  })

  describe('filter sections', () => {
    it('renders period filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-container-Period')).toBeInTheDocument()
    })

    it('takes an older link’s years out together with the period (ENT-004)', () => {
      render(<EntityAnalyticsFilter />)

      fireEvent.click(screen.getByTestId('clear-Period'))

      // Strictly: a call without `reporting_years` would leave them in the address.
      expect(mockSetFilter.mock.lastCall?.[0]).toStrictEqual({ report_period: undefined, reporting_years: undefined })
    })

    it('renders entities filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-list-Entities')).toBeInTheDocument()
    })

    it('renders UAT filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-list-UAT')).toBeInTheDocument()
    })

    it('renders county filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-list-County')).toBeInTheDocument()
    })

    it('hides the DEPRECATED entity type section unless a legacy URL carries values', () => {
      // entity_type is the legacy coarse taxonomy, replaced by Tags. The
      // section stays reachable only so old links remain visible and clearable.
      render(<EntityAnalyticsFilter />)

      expect(screen.queryByTestId('filter-list-Entity Type')).not.toBeInTheDocument()
    })

    it('renders functional classification filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-list-Functional Classification')).toBeInTheDocument()
    })

    it('renders economic classification filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-list-Economic Classification')).toBeInTheDocument()
    })

    it('renders budget sector filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-list-Budget Sector')).toBeInTheDocument()
    })

    it('renders funding source filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-list-Funding Source')).toBeInTheDocument()
    })

    it('renders tags filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-list-Tags')).toBeInTheDocument()
    })

    it('renders report type filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-radio-Report Type')).toBeInTheDocument()
    })

    it('renders is UAT filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-container-Is UAT')).toBeInTheDocument()
    })

    it('renders amount range filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-range-Amount Range')).toBeInTheDocument()
    })

    it('renders population range filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-range-Population Range')).toBeInTheDocument()
    })
  })

  describe('exclude filters section', () => {
    it('renders exclude filters accordion', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByText('Exclude Filters')).toBeInTheDocument()
    })
  })

  describe('view type selection', () => {
    it('calls setView when view type is changed', () => {
      render(<EntityAnalyticsFilter />)

      const lineItemsButton = screen.getByTestId('view-option-line-items')
      fireEvent.click(lineItemsButton)

      expect(mockSetView).toHaveBeenCalledWith('line-items')
    })
  })

  describe('clear filters functionality', () => {
    it('does not show clear button when no filters are active', () => {
      render(<EntityAnalyticsFilter />)

      // No clear button should be visible when no filters active
      const clearButtons = screen.queryAllByRole('button', { name: /clear filters/i })
      expect(clearButtons.length).toBe(0)
    })
  })

  describe('prefix filters', () => {
    it('renders functional prefixes filter', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-prefix-Functional Prefixes')).toBeInTheDocument()
    })

    it('renders economic prefixes filter', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-prefix-Economic Prefixes')).toBeInTheDocument()
    })
  })

  describe('main creditor filter', () => {
    it('renders main creditor filter section', () => {
      render(<EntityAnalyticsFilter />)

      expect(screen.getByTestId('filter-container-Main Creditor')).toBeInTheDocument()
    })
  })
})
