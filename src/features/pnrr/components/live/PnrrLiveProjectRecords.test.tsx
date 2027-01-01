import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { usePnrrLiveProject, usePnrrLiveProjectHistory, usePnrrLiveStatus } from '../../hooks/use-pnrr-live-data'
import { makeFixtureRelease, makeObservation } from '../../lib/pnrr-api-snapshot.fixture'
import { PnrrLiveProjectPage } from './PnrrLivePages'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('../../hooks/use-pnrr-live-data', () => ({
  usePnrrLiveStatus: vi.fn(),
  usePnrrLiveProject: vi.fn(),
  usePnrrLiveProjectHistory: vi.fn(),
}))

const settled = <T,>(data: T) => ({ data, isLoading: false, isSuccess: true, error: null }) as never

describe('PnrrLiveProjectPage', () => {
  it('counts the rows of one project as records, not updates, each row apart', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const row = makeObservation()
    vi.mocked(usePnrrLiveStatus).mockReturnValue(settled({ pnrrCurrentRelease: makeFixtureRelease(), pnrrCapabilities: [] }))
    vi.mocked(usePnrrLiveProject).mockReturnValue(settled(row))
    vi.mocked(usePnrrLiveProjectHistory).mockReturnValue(settled([row, { ...row, sourceObservationId: 'obs-1b' }]))
    render(<PnrrLiveProjectPage projectKey={row.projectKey} />)

    expect(screen.getAllByText('2 records')).toHaveLength(2)
    expect(screen.getByRole('table', { name: "MIPE's records of this project" })).toBeInTheDocument()
    expect(screen.queryByText(/updates/)).not.toBeInTheDocument()
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('speaks of records also before they are read', () => {
    const row = makeObservation()
    vi.mocked(usePnrrLiveStatus).mockReturnValue(settled({ pnrrCurrentRelease: makeFixtureRelease(), pnrrCapabilities: [] }))
    vi.mocked(usePnrrLiveProject).mockReturnValue(settled(row))
    vi.mocked(usePnrrLiveProjectHistory).mockReturnValue({ data: undefined, isLoading: true, isSuccess: false, error: null } as never)
    render(<PnrrLiveProjectPage projectKey={row.projectKey} />)

    expect(screen.getByText('The records load separately')).toBeInTheDocument()
    expect(screen.getByText('Open to see the records')).toBeInTheDocument()
    expect(screen.queryByText(/updates/)).not.toBeInTheDocument()
  })
})
