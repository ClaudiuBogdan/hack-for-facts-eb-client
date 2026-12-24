import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PnrrLiveProject } from '@/schemas/pnrr-live'
import { usePnrrLiveOrganizationProjects, usePnrrLiveProject, usePnrrLiveProjectHistory, usePnrrLiveProjects, usePnrrLiveStatus } from '../hooks/use-pnrr-live-data'
import type { usePnrrFilterState } from '../hooks/usePnrrFilterState'
import { makeFixtureRelease, makeFixtureSnapshot, makeObservation } from '../lib/pnrr-api-snapshot.fixture'
import { buildPnrrWorkerModelFromApiSnapshot, buildProjectPage } from '../workers/pnrr-query-model'
import { PnrrLiveOrganizationPage, PnrrLiveProjectPage, PnrrLiveProjectsPage } from './live/PnrrLivePages'
import { PnrrMapDetailsDrawer } from './PnrrMapDetailsDrawer'
import { PnrrProjectsPreview } from './PnrrProjectsPreview'
import { PnrrProjectDrawer } from './table/PnrrProjectDrawer'
import { PnrrProjectTable } from './table/PnrrProjectTable'
import { PnrrBeneficiariesView } from './tabs/PnrrBeneficiariesView'

/** Every place of the PNRR pages that shows a project, with its title, with a title the API withholds, and with none. */

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string> }) => (
    <a href={Object.entries(params ?? {}).reduce((path, [key, value]) => path.replace(`$${key}`, value), to)}>{children}</a>
  ),
}))
// The switch for the API's flag, which these tests turn: on unless a test says otherwise.
const flag = vi.hoisted(() => ({ served: true }))
vi.mock('../lib/title-flag', () => ({
  get PNRR_TITLE_FLAG_SERVED() {
    return flag.served
  },
}))
vi.mock('./PnrrEntityShortcutLinks', () => ({ PnrrEntityShortcutLinks: () => null }))
const detail = vi.hoisted(() => ({ beneficiary: null as unknown }))
vi.mock('../hooks/usePnrrData', () => ({
  usePnrrProjectDetail: () => ({ data: undefined, isLoading: false, isError: false }),
  usePnrrBeneficiaryDetail: () => ({ data: { beneficiary: detail.beneficiary }, isLoading: false, isError: false }),
}))
vi.mock('../hooks/use-pnrr-live-data', () => ({
  usePnrrLiveStatus: vi.fn(),
  usePnrrLiveOrganization: () => ({ data: undefined, isLoading: false, error: null }),
  usePnrrLiveOrganizationProfile: () => ({ data: undefined, isLoading: false, error: null }),
  usePnrrLiveOrganizationProjects: vi.fn(),
  usePnrrLiveProjects: vi.fn(),
  usePnrrLiveProjectFacets: () => ({ data: undefined, isLoading: false, error: null }),
  usePnrrLiveProject: vi.fn(),
  usePnrrLiveProjectHistory: vi.fn(),
}))

const SHORT = 'Titlu neafișat'
const REASON = 'Titlul nu este afișat, deoarece poate conține numele unei persoane.'
const CUI = '4267117'

const live = (key: string, patch: Partial<PnrrLiveProject> = {}) => makeObservation({ projectKey: key, sourceObservationId: key, commitmentBusinessId: key, contractNumber: `C-${key}`, ...patch })
const TITLED = live('1', { contractTitle: 'Reabilitare spital' })
const WITHHELD = live('2', { contractTitle: null, contractTitleWithheld: 'privacy' })
const WITHHELD_TOO = live('3', { contractTitle: null, contractTitleWithheld: 'privacy' })
const ABSENT = live('4', { contractTitle: null, contractTitleWithheld: null })

/** The same projects as the dashboard's rows, through its own model. */
const rowsOf = (...projects: readonly PnrrLiveProject[]) =>
  buildProjectPage(buildPnrrWorkerModelFromApiSnapshot({ ...makeFixtureSnapshot(), observations: [...projects] }).projects, {})
const row = (project: PnrrLiveProject) => rowsOf(project).rows[0]!

const filterState = (search: object = {}) =>
  ({ search: { view: 'projects', page: 1, pageSize: 25, sortBy: 'value', sortOrder: 'desc', ...search }, openProjectPanel: vi.fn(), closePanel: vi.fn(), setPagination: vi.fn(), setSorting: vi.fn(), clearFilters: vi.fn(), setView: vi.fn(), openBeneficiaryPanel: vi.fn(), setBeneficiarySorting: vi.fn(), setBeneficiaryPagination: vi.fn(), showBeneficiaryProjects: vi.fn(), setBeneficiarySearch: vi.fn() }) as unknown as ReturnType<typeof usePnrrFilterState>
const settled = <T,>(data: T) => ({ data, isLoading: false, isSuccess: true, error: null })

beforeEach(() => {
  flag.served = true
  vi.mocked(usePnrrLiveStatus).mockReturnValue(
    settled({ pnrrCurrentRelease: makeFixtureRelease(), pnrrCapabilities: [{ id: 'organizations', releaseId: 'r', state: 'abstained', reasonCodes: [], limitation: null }] }) as never,
  )
  vi.mocked(usePnrrLiveProjectHistory).mockReturnValue(settled([]) as never)
})

/** Each list, drawn with the projects given. */
const LISTS: Readonly<Record<string, (...projects: readonly PnrrLiveProject[]) => ReactNode>> = {
  'the projects table and its cards': (...projects) => <PnrrProjectTable page={rowsOf(...projects)} filterState={filterState()} />,
  'the overview’s largest projects': (...projects) => <PnrrProjectsPreview projects={projects.map(row)} projectCount={projects.length} filterState={filterState({ view: 'overview' })} />,
  'the map’s panel': (...projects) => <PnrrMapDetailsDrawer open title="Cluj" eyebrow="Județ" projects={projects.map(row)} onClose={vi.fn()} />,
  'a beneficiary’s panel': (...projects) => {
    const beneficiary = { name: 'Municipiul București', cui: CUI, aliases: [], count: projects.length, value: 1, techProgressAvg: null, finProgressAvg: null, primaryComponentCode: 'C12', extraComponentCount: 0 }
    detail.beneficiary = { ...beneficiary, projects: projects.map(row) }
    return (
      <PnrrBeneficiariesView
        page={{ rows: [beneficiary], totalCount: 1, page: 1, pageSize: 25, totalPages: 1, sortBy: 'value', sortOrder: 'desc' }}
        filterState={filterState({ view: 'beneficiaries', panel: 'beneficiary', panelBeneficiaryCui: CUI })}
      />
    )
  },
  'an organization’s page': (...projects) => {
    vi.mocked(usePnrrLiveOrganizationProjects).mockReturnValue({ ...settled({ pages: [{ edges: projects.map((node) => ({ cursor: node.projectKey, node })) }] }), hasNextPage: false } as never)
    return <PnrrLiveOrganizationPage cui={CUI} />
  },
  'the list of the API’s own pages': (...projects) => {
    vi.mocked(usePnrrLiveProjects).mockReturnValue(settled({ edges: projects.map((node) => ({ cursor: node.projectKey, node })), pageInfo: { hasNextPage: false, endCursor: null } }) as never)
    return <PnrrLiveProjectsPage search={{}} onSearch={vi.fn()} />
  },
}

describe.each(Object.entries(LISTS))('%s', (_place, draw) => {
  it('shows a title as it is sent, and no note', () => {
    render(draw(TITLED))
    expect(screen.getAllByText('Reabilitare spital').length).toBeGreaterThan(0)
    expect(screen.queryByText(REASON)).not.toBeInTheDocument()
    expect(screen.queryByText(SHORT)).not.toBeInTheDocument()
  })

  it('says a withheld title in two words, and why once, without its contract in the title’s place', () => {
    const { container } = render(draw(WITHHELD, TITLED, WITHHELD_TOO))
    expect(screen.getAllByText(SHORT, { exact: false }).length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText(REASON)).toHaveLength(1)
    // In the title's own words: nothing seen but the short form.
    for (const title of screen.getAllByTitle(REASON)) expect(title.firstChild?.textContent).toBe(SHORT)
    expect((container.ownerDocument.body.textContent ?? '').includes('undefined')).toBe(false)
  })

  it('gives today’s name to a project whose source has no title, and no reason', () => {
    render(draw(ABSENT))
    expect(screen.getAllByText('Contract C-4', { exact: false }).length).toBeGreaterThan(0)
    expect(screen.queryByText(REASON)).not.toBeInTheDocument()
  })
})

describe('two projects without a title in one list', () => {
  it.each(Object.entries(LISTS).filter(([place]) => place !== 'a beneficiary’s panel'))('are told apart by the name of what opens them: %s', (_place, draw) => {
    render(draw(WITHHELD, WITHHELD_TOO))
    const opening = [...screen.queryAllByRole('link'), ...screen.queryAllByRole('button'), ...screen.queryAllByRole('row')].filter((element) => (element.getAttribute('aria-label') ?? element.textContent ?? '').includes(SHORT))
    const nameOf = (element: HTMLElement) => element.getAttribute('aria-label') ?? element.textContent ?? ''
    expect(opening.length).toBeGreaterThanOrEqual(2)
    for (const element of opening) expect(nameOf(element)).toMatch(/Contract C-[23]/u)
    expect(opening.some((element) => nameOf(element).includes('Contract C-2'))).toBe(true)
    expect(opening.some((element) => nameOf(element).includes('Contract C-3'))).toBe(true)
  })
})

describe('a project’s own panel and page', () => {
  const panel = (project: PnrrLiveProject) => render(<PnrrProjectDrawer project={row(project)} onClose={vi.fn()} />)
  const page = (project: PnrrLiveProject) => {
    vi.mocked(usePnrrLiveProject).mockReturnValue(settled(project) as never)
    return render(<PnrrLiveProjectPage projectKey={project.projectKey} />)
  }

  it.each([['panel', panel], ['page', page]] as const)('%s: gives the reason in full under the heading, the contract in its own place', (_name, open) => {
    open(WITHHELD)
    expect(screen.getByRole('heading', { level: 2, name: new RegExp(`^${SHORT}`, 'u') })).toBeInTheDocument()
    expect(screen.getByText(REASON)).toBeVisible()
    expect(screen.getAllByText('C-2').length).toBeGreaterThan(0)
  })

  it.each([['panel', panel], ['page', page]] as const)('%s: heads a project without a title with its contract, with no reason', (_name, open) => {
    open(ABSENT)
    expect(screen.getByRole('heading', { level: 2, name: 'Contract C-4' })).toBeInTheDocument()
    expect(screen.queryByText(REASON)).not.toBeInTheDocument()
  })
})

describe('a search that finds no project', () => {
  const HINT = 'Titles that are not shown cannot be searched.'
  const empty = (search: object) => render(<PnrrProjectTable page={{ ...rowsOf(TITLED), rows: [], totalCount: 0 }} filterState={filterState(search)} />)

  it('says that withheld titles are not in it, only when words were searched', () => {
    const { unmount } = empty({ search: 'spital' })
    expect(screen.getByText(HINT, { exact: false })).toBeInTheDocument()
    unmount()
    empty({})
    expect(screen.queryByText(HINT, { exact: false })).not.toBeInTheDocument()
  })

  it('says nothing of such titles while the API has no flag for them', () => {
    flag.served = false
    empty({ search: 'spital' })
    expect(screen.queryByText(HINT, { exact: false })).not.toBeInTheDocument()
  })
})
