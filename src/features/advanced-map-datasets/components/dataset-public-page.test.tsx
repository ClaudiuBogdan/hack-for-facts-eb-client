import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdvancedMapDatasetPublicPage } from './dataset-public-page'

const VALID_ID = '00000000-0000-4000-8000-000000000000'

const mocks = vi.hoisted(() => ({
  query: { current: { isLoading: false, error: null as (Error & { status?: number }) | null, data: undefined as unknown, refetch: vi.fn() } },
  enabled: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: Readonly<{ children: ReactNode; to: string }>) => <a href={to}>{children}</a>,
  useNavigate: () => vi.fn(),
  useCanGoBack: () => false,
}))

vi.mock('@/features/advanced-map-datasets/hooks/use-advanced-map-datasets', () => ({
  useAdvancedMapDatasetPublicDetailQuery: (_publicId: string, enabled: boolean) => {
    mocks.enabled(enabled)
    return mocks.query.current
  },
}))

describe('AdvancedMapDatasetPublicPage state screens', () => {
  beforeEach(() => {
    mocks.query.current = { isLoading: false, error: null, data: undefined, refetch: vi.fn() }
    mocks.enabled.mockReset()
  })

  it('shows a malformed link as the site’s 404, without reading', () => {
    render(<AdvancedMapDatasetPublicPage publicId="nope" />)

    expect(mocks.enabled).toHaveBeenCalledWith(false)
    expect(screen.getByRole('heading', { level: 1, name: "This data series isn't public (or no longer is)" })).toBeInTheDocument()
    expect(screen.getByText('404')).toBeInTheDocument()
    expect(document.querySelector('[data-character="search"]')).not.toBeNull()
  })

  it.each([404, 400])('shows an API %s as the site’s 404, without the API message', (status) => {
    mocks.query.current = { ...mocks.query.current, error: Object.assign(new Error('Public dataset not found'), { status }) }
    render(<AdvancedMapDatasetPublicPage publicId={VALID_ID} />)

    expect(screen.getByRole('heading', { level: 1, name: "This data series isn't public (or no longer is)" })).toBeInTheDocument()
    expect(screen.queryByText('Public dataset not found')).not.toBeInTheDocument()
  })

  it('shows another failure as the torn page, without the API message, and reads it again on retry', () => {
    mocks.query.current = { ...mocks.query.current, error: Object.assign(new Error('Internal failure'), { status: 500 }) }
    render(<AdvancedMapDatasetPublicPage publicId={VALID_ID} />)

    expect(screen.getByRole('heading', { level: 1, name: "We couldn't load the data series" })).toBeInTheDocument()
    expect(document.querySelector('[data-character="torn"]')).not.toBeNull()
    expect(screen.queryByText('Internal failure')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(mocks.query.current.refetch).toHaveBeenCalledTimes(1)
  })
})
