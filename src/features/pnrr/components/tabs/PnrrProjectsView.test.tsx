import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { usePnrrFilterState } from '../../hooks/usePnrrFilterState'
import { PnrrProjectsView } from './PnrrProjectsView'

vi.mock('../table/PnrrProjectTable', () => ({
  PnrrProjectTable: () => <div data-testid="pnrr-project-table" />,
}))

vi.mock('../filters/PnrrProjectSearchInput', () => ({
  PnrrProjectSearchInput: () => <div data-testid="pnrr-project-search" />,
}))

describe('PnrrProjectsView', () => {
  it.each([
    [1, 1, /1 project · 1 record$/],
    [21_786, 24_967, /21.786 projects · 24.967 records$/],
  ])('counts %i projects and %i records in words that agree', (totalCount, projectRecordCount, expected) => {
    const { container } = render(
      <PnrrProjectsView
        page={{ rows: [], totalCount, page: 1, pageSize: 25, totalPages: 1, sortBy: 'value', sortOrder: 'desc' }}
        projectRecordCount={projectRecordCount}
        filterState={{} as ReturnType<typeof usePnrrFilterState>}
      />,
    )

    expect(container).toHaveTextContent(expected)
  })
})
