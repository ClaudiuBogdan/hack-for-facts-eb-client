/**
 * ClassificationGrid Component Tests
 *
 * This file tests the ClassificationGrid component which displays
 * a virtualized list of classification items.
 *
 * Pattern: Virtualized List Component Testing
 * - Mock react-virtual
 * - Test empty state
 * - Test item rendering
 * - Test the links of the rows
 */

import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { ClassificationGrid } from './ClassificationGrid'
import type { ClassificationNode } from '@/types/classification-explorer'

// ============================================================================
// MOCKS
// ============================================================================

// Mock Lingui
vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings[0],
  msg: (strings: TemplateStringsArray) => strings[0],
}))

// Mock TanStack Router
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, className }: { children: React.ReactNode; to: string; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))

// Mock lucide-react icons
vi.mock('lucide-react', () => ({
  ChevronRight: () => <span data-testid="chevron-right" />,
  Layers: () => <span data-testid="layers-icon" />,
}))

// Mock react-virtual - simplified version that renders all items
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 72,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * 72,
        size: 72,
      })),
    measureElement: vi.fn(),
  }),
}))

// Mock TextHighlight to simplify testing
vi.mock('./TextHighlight', () => ({
  TextHighlight: ({ text }: { text: string }) => <span>{text}</span>,
}))

// ============================================================================
// TEST DATA
// ============================================================================

const createItem = (code: string, name: string): ClassificationNode =>
  ({
    code,
    name,
    level: 1,
    children: [],
    hasChildren: false,
  }) as unknown as ClassificationNode

const singleItem = [createItem('51', 'Education')]

const multipleItems = [
  createItem('51', 'Education'),
  createItem('52', 'Healthcare'),
  createItem('53', 'Social Protection'),
]

const itemWithoutName = [createItem('99', '')]

// ============================================================================
// TESTS
// ============================================================================

describe('ClassificationGrid', () => {
  describe('empty state', () => {
    it('shows empty message when no items', () => {
      render(<ClassificationGrid items={[]} type="functional" />)

      expect(screen.getByText('No classifications found')).toBeInTheDocument()
    })

    it('shows layers icon in empty state', () => {
      render(<ClassificationGrid items={[]} type="functional" />)

      expect(screen.getByTestId('layers-icon')).toBeInTheDocument()
    })
  })

  describe('stats bar', () => {
    it('shows item count', () => {
      render(<ClassificationGrid items={multipleItems} type="functional" />)

      expect(screen.getByText('3')).toBeInTheDocument()
    })

    it('shows "classifications" label', () => {
      render(<ClassificationGrid items={singleItem} type="functional" />)

      expect(screen.getByText('classifications')).toBeInTheDocument()
    })

    it('shows layers icon in stats bar', () => {
      render(<ClassificationGrid items={singleItem} type="functional" />)

      // There should be a layers icon in the stats bar
      expect(screen.getByTestId('layers-icon')).toBeInTheDocument()
    })
  })

  describe('item rendering', () => {
    it('renders item code', () => {
      render(<ClassificationGrid items={singleItem} type="functional" />)

      expect(screen.getByText('51')).toBeInTheDocument()
    })

    it('renders item name', () => {
      render(<ClassificationGrid items={singleItem} type="functional" />)

      expect(screen.getByText('Education')).toBeInTheDocument()
    })

    it('renders multiple items', () => {
      render(<ClassificationGrid items={multipleItems} type="functional" />)

      expect(screen.getByText('51')).toBeInTheDocument()
      expect(screen.getByText('52')).toBeInTheDocument()
      expect(screen.getByText('53')).toBeInTheDocument()
    })

    it('shows the number alone for items without name', () => {
      render(<ClassificationGrid items={itemWithoutName} type="functional" />)

      expect(screen.getByRole('link').textContent?.trim()).toBe('99')
    })

    it('renders chevron icons', () => {
      render(<ClassificationGrid items={multipleItems} type="functional" />)

      const chevrons = screen.getAllByTestId('chevron-right')
      expect(chevrons).toHaveLength(3)
    })
  })

  describe('links', () => {
    it('makes each row a link to its code, in the list it belongs to', () => {
      const { rerender } = render(<ClassificationGrid items={multipleItems} type="functional" />)
      expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
        '/classifications/functional/51',
        '/classifications/functional/52',
        '/classifications/functional/53',
      ])

      rerender(<ClassificationGrid items={singleItem} type="economic" />)
      expect(screen.getByRole('link')).toHaveAttribute('href', '/classifications/economic/51')
    })
  })

  describe('search term', () => {
    it('renders without search term', () => {
      render(<ClassificationGrid items={singleItem} type="functional" />)

      expect(screen.getByText('Education')).toBeInTheDocument()
    })

    it('passes searchTerm to items', () => {
      render(
        <ClassificationGrid
          items={singleItem}
          type="functional"
          searchTerm="edu"
        />
      )

      // TextHighlight is mocked to just render text
      expect(screen.getByText('Education')).toBeInTheDocument()
    })
  })

  describe('virtualization', () => {
    const manyItems = Array.from({ length: 101 }, (_, index) => createItem(String(index + 100), `Item ${index}`))

    it('renders a long list in the virtualized container', () => {
      const { container } = render(<ClassificationGrid items={manyItems} type="functional" />)

      expect(container.querySelector('[style*="contain"]')).toBeInTheDocument()
      expect(container.querySelectorAll('[data-index]')).toHaveLength(101)
    })

    it('renders a list of chapters whole, in a box of the same size', () => {
      const { container } = render(<ClassificationGrid items={multipleItems} type="functional" />)

      expect(container.querySelector('[style*="contain"]')).toBeInTheDocument()
      expect(container.querySelectorAll('[data-index]')).toHaveLength(0)
      expect(screen.getAllByRole('link')).toHaveLength(3)
    })
  })
})
