import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { usePnrrFilterState } from '../hooks/usePnrrFilterState'
import type { PnrrWorkerMapModel } from '../workers/pnrr-worker-types'
import { PnrrMapPreview } from './PnrrMapPreview'

vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: () => ({ data: undefined, isLoading: true }) }))
vi.mock('../lib/usePnrrCurrency', () => ({ usePnrrCurrency: () => 'RON' }))

const model = (uatProjectCount: number) => ({ uatProjectCount, series: { data: [] } }) as unknown as PnrrWorkerMapModel
const filterState = { search: {} } as unknown as ReturnType<typeof usePnrrFilterState>

describe('PnrrMapPreview', () => {
  it.each([
    [1, '1 project with location'],
    [2, '2 projects with location'],
  ])('writes the word for the number of projects: %i', (count, text) => {
    render(<PnrrMapPreview model={model(count)} filterState={filterState} />)
    expect(screen.getByText(text)).toBeInTheDocument()
  })
})
