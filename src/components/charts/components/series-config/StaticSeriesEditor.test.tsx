import type { ComponentProps, ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { StaticSeriesEditor } from './StaticSeriesEditor'

// A text that goes through the translation stands in brackets.
vi.mock('@lingui/react/macro', () => ({ Trans: ({ children }: { children: ReactNode }) => <>[{children}]</> }))
vi.mock('../../hooks/useChartStore', () => ({ useChartStore: () => ({ updateSeries: vi.fn() }) }))
vi.mock('@/hooks/filters/useDatasetStore', () => ({ useDatasetStore: () => ({ get: () => null, add: vi.fn() }) }))
vi.mock('./DatasetList', () => ({ DatasetList: () => null }))

it('translates its heading', () => {
  render(<StaticSeriesEditor series={{ id: 's', type: 'static-series' } as ComponentProps<typeof StaticSeriesEditor>['series']} />)
  expect(screen.getByText('[Dataset Configuration]')).toBeInTheDocument()
})
