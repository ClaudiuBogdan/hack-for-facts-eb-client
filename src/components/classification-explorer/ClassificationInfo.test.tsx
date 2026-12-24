/**
 * ClassificationInfo Component Tests
 *
 * This file tests the ClassificationInfo component which displays
 * classification details: the parent link and what the lists say of the code.
 *
 * Pattern: Feature Component Testing
 * - Mock hooks
 * - Mock child components
 * - Test conditional rendering
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { ClassificationInfo } from './ClassificationInfo'
import type { ClassificationEntry, ClassificationHierarchy, ClassificationNode, ClassificationType } from '@/types/classification-explorer'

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
  Link: ({
    children,
    to,
    params,
  }: {
    children: React.ReactNode
    to: string
    params?: Record<string, string>
  }) => (
    <a
      href={Object.entries(params ?? {}).reduce(
        (currentValue, [key, value]) =>
          currentValue.replace(`$${key}`, encodeURIComponent(String(value))),
        to,
      )}
      data-testid="router-link"
    >
      {children}
    </a>
  ),
}))

vi.mock('./ClassificationShortText', () => ({
  ClassificationShortText: ({ type, code, isOnItsPage }: { type: string; code: string; isOnItsPage?: boolean }) => (
    <div data-testid="short-text" data-type={type} data-code={code} data-on-its-page={isOnItsPage} />
  ),
}))

// Mock child components
vi.mock('./ClassificationActions', () => ({
  ClassificationActions: ({ type, code }: { type: string; code: string }) => (
    <div data-testid="actions" data-type={type} data-code={code} />
  ),
}))

// ============================================================================
// TEST DATA
// ============================================================================

const createNode = (
  code: string,
  name: string,
  parent?: string
): ClassificationNode =>
  ({
    code,
    name,
    parent,
    level: parent ? 2 : 1,
    children: [],
    hasChildren: false,
  }) as unknown as ClassificationNode

const placeOf = (node: ClassificationNode, parent?: ClassificationEntry): ClassificationHierarchy => ({
  node,
  parents: parent ? [parent] : [],
  children: [],
  siblings: [],
})

// ============================================================================
// TESTS
// ============================================================================

describe('ClassificationInfo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('card structure', () => {
    it('renders in a card container', () => {
      const node = createNode('51', 'Education')
      const { container } = render(
        <ClassificationInfo type="functional" hierarchy={placeOf(node)} />
      )

      expect(container.querySelector('[class*="rounded"]')).toBeInTheDocument()
    })

    it('renders actions component', () => {
      const node = createNode('51', 'Education')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      expect(screen.getByTestId('actions')).toBeInTheDocument()
    })

    it('renders what the lists say of the code, for its own page', () => {
      const node = createNode('51', 'Education')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      expect(screen.getByTestId('short-text')).toHaveAttribute('data-on-its-page', 'true')
    })
  })

  describe('parent link', () => {
    it('shows "All Classifications" link when no parent', () => {
      const node = createNode('51', 'Education')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      expect(screen.getByText('All Classifications')).toBeInTheDocument()
    })

    it('creates correct link to all classifications', () => {
      const node = createNode('51', 'Education')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      const link = screen.getByTestId('router-link')
      expect(link).toHaveAttribute('href', '/classifications/functional')
    })

    it('shows "Parent" label when parent exists', () => {
      const node = createNode('51.01', 'Primary Education', '51')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      // Parent and : are in the same span
      expect(screen.getByText(/Parent/)).toBeInTheDocument()
    })

    it('shows parent code', () => {
      const node = createNode('51.01', 'Primary Education', '51')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      expect(screen.getByText('51')).toBeInTheDocument()
    })

    it('shows parent name when available', () => {
      const node = createNode('51.01', 'Primary Education', '51')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node, { code: '51', name: 'Education' })} />)

      expect(screen.getByText('Education')).toBeInTheDocument()
    })

    it('creates correct link to parent', () => {
      const node = createNode('51.01', 'Primary Education', '51')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      const link = screen.getByTestId('router-link')
      expect(link).toHaveAttribute('href', '/classifications/functional/51')
    })
  })

  describe('prop passing', () => {
    it('passes type to actions', () => {
      const node = createNode('51', 'Education')
      render(<ClassificationInfo type="economic" hierarchy={placeOf(node)} />)

      expect(screen.getByTestId('actions')).toHaveAttribute(
        'data-type',
        'economic'
      )
    })

    it('passes code to actions', () => {
      const node = createNode('51', 'Education')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      expect(screen.getByTestId('actions')).toHaveAttribute('data-code', '51')
    })

    it('passes type to the short text', () => {
      const node = createNode('51', 'Education')
      render(<ClassificationInfo type="economic" hierarchy={placeOf(node)} />)

      expect(screen.getByTestId('short-text')).toHaveAttribute(
        'data-type',
        'economic'
      )
    })

    it('passes code to the short text', () => {
      const node = createNode('51', 'Education')
      render(<ClassificationInfo type="functional" hierarchy={placeOf(node)} />)

      expect(screen.getByTestId('short-text')).toHaveAttribute(
        'data-code',
        '51'
      )
    })
  })

  describe('type handling', () => {
    const types: ClassificationType[] = ['functional', 'economic']

    types.forEach((type) => {
      it(`creates correct base path for ${type} type`, () => {
        const node = createNode('51', 'Education')
        render(<ClassificationInfo type={type} hierarchy={placeOf(node)} />)

        const link = screen.getByTestId('router-link')
        expect(link).toHaveAttribute('href', `/classifications/${type}`)
      })
    })
  })
})
