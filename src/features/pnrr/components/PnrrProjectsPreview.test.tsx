import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { usePnrrFilterState } from '../hooks/usePnrrFilterState'
import { makeObservation } from '../lib/pnrr-api-snapshot.fixture'
import { processPnrrApiObservations } from '../lib/data-transform'
import { PnrrProjectsPreview } from './PnrrProjectsPreview'

const project = vi.hoisted(() => ({ current: null as unknown }))
vi.mock('../hooks/usePnrrData', () => ({ usePnrrProjectDetail: () => ({ data: { project: project.current } }) }))
vi.mock('./PnrrEntityShortcutLinks', () => ({ PnrrEntityShortcutLinks: () => null }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a>,
}))

describe('PnrrProjectsPreview', () => {
  it('leaves the panel of an open project to the overview around it, which would else show it twice', () => {
    const { projects } = processPnrrApiObservations([makeObservation()])
    project.current = projects[0]
    const filterState = {
      search: { panel: 'project', panelProjectId: projects[0].id },
      closePanel: vi.fn(),
    } as unknown as ReturnType<typeof usePnrrFilterState>
    render(<PnrrProjectsPreview projects={projects} projectCount={1} filterState={filterState} />)

    expect(screen.getByRole('heading', { name: 'Projects' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
