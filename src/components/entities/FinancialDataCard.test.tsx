import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { GroupedItemsDisplay } from './FinancialDataCard'
import type { GroupedChapter } from '@/schemas/financial'

// ============================================================================
// MOCKS
// ============================================================================

// Mock GroupedChapterAccordion to simplify tree and verify props
vi.mock('./GroupedChapterAccordion', () => ({
  default: ({ ch }: { ch: GroupedChapter }) => (
    <div data-testid={`chapter-${ch.prefix}`}>
      {ch.description} - Amount: {ch.totalAmount}
    </div>
  ),
}))

// Mock Lingui
vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings[0],
  msg: (strings: TemplateStringsArray) => strings[0],
  plural: (value: any, { one, other }: any) => (value === 1 ? one : other),
}))

// ============================================================================
// TEST DATA
// ============================================================================

const mockGroups: GroupedChapter[] = [
  {
    prefix: '51.02',
    description: 'Transfers',
    totalAmount: 1000,
    functionals: [
      {
        code: '51.02.01',
        name: 'Transfer Func',
        totalAmount: 1000,
        economics: [
          { code: '51.01', amount: 1000, name: 'Transfers' }
        ]
      }
    ],
  },
  {
    prefix: '67.02',
    description: 'Culture',
    totalAmount: 2000,
    functionals: [
      {
        code: '67.02.03',
        name: 'Museums',
        totalAmount: 2000,
        economics: [
          { code: '20.01', amount: 2000, name: 'Goods' }
        ]
      }
    ],
  },
]

describe('GroupedItemsDisplay', () => {
  it('lists each chapter', () => {
    render(<GroupedItemsDisplay groups={mockGroups} baseTotal={3000} searchTerm="" />)

    expect(screen.getByTestId('chapter-51.02')).toBeInTheDocument()
    expect(screen.getByTestId('chapter-67.02')).toBeInTheDocument()
  })

  it('says that there is nothing to show', () => {
    render(<GroupedItemsDisplay groups={[]} baseTotal={0} searchTerm="" />)

    expect(screen.getByText('No data available')).toBeInTheDocument()
  })

  it('says a search found nothing with a catalogue text, not an English sentence', () => {
    render(<GroupedItemsDisplay groups={[]} baseTotal={0} searchTerm="ec:99" />)

    expect(screen.getByText('Niciun rezultat.')).toBeInTheDocument()
  })
})
