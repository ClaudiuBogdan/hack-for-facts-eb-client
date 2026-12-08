import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdvancedMapDatasetListPage } from './dataset-list-page'

const mocks = vi.hoisted(() => ({
  auth: { current: { isLoaded: true, isSignedIn: true } },
  owner: { current: { isLoading: false, error: null as Error | null, data: [] as unknown[], refetch: vi.fn() } },
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: Readonly<{ children: ReactNode; to: string }>) => <a href={to}>{children}</a>,
  useNavigate: () => vi.fn(),
}))

vi.mock('@/lib/auth', () => ({
  useAuth: () => mocks.auth.current,
  AuthSignInButton: ({ children }: Readonly<{ children: ReactNode }>) => <>{children}</>,
}))

vi.mock('@/features/advanced-map-datasets/hooks/use-advanced-map-datasets', () => ({
  useAdvancedMapDatasetsOwnerListQuery: () => mocks.owner.current,
  useAdvancedMapDatasetsPublicListQuery: () => ({ isLoading: false, error: null, data: [] }),
  useDeleteAdvancedMapDatasetMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

describe('AdvancedMapDatasetListPage state screens', () => {
  beforeEach(() => {
    mocks.auth.current = { isLoaded: true, isSignedIn: true }
    mocks.owner.current = { isLoading: false, error: null, data: [], refetch: vi.fn() }
  })

  it('shows a signed-out reader the maps sign-in scene, with the public map beside sign-in', () => {
    mocks.auth.current = { isLoaded: true, isSignedIn: false }
    render(<AdvancedMapDatasetListPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in to add your own data' })).toBeInTheDocument()
    expect(document.querySelector('[data-character="key"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See the local budgets map' })).toHaveAttribute('href', '/map')
  })

  it('shows a failed list as the torn page, without the API message, and reads it again on retry', () => {
    mocks.owner.current = { ...mocks.owner.current, error: new Error('Internal failure') }
    render(<AdvancedMapDatasetListPage />)

    expect(screen.getByRole('heading', { level: 1, name: "We couldn't load your data series" })).toBeInTheDocument()
    expect(screen.queryByText('Internal failure')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(mocks.owner.current.refetch).toHaveBeenCalledTimes(1)
  })
})
