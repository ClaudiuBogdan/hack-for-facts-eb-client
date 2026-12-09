import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentCommittee } from '@/schemas/parliament'

// Capture the params the page passes to the committees hook.
const useCommitteesMock = vi.fn()
vi.mock('../hooks/use-parliament-data', () => ({
  // The page runs TWO reads, one per chamber, both bound to the chosen
  // legislature. The mock answers per chamber so the roster on screen is not
  // the same page counted twice.
  useParliamentCommitteesBrowse: (params: unknown, options?: unknown) =>
    useCommitteesMock(params, options),
}))
vi.mock('./parliament-shell', () => ({
  ParliamentShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
const navigateMock = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, ...rest }: { children: React.ReactNode }) => (
    <a {...(rest as Record<string, unknown>)}>{children}</a>
  ),
  useNavigate: () => navigateMock,
}))

import { ParliamentCommitteesPage } from './parliament-committees-page'
import {
  parseCommitteeBrowseSearch,
  toCommitteeQueryParams,
} from '../lib/committee-browse-search'

const committee: ParliamentCommittee = {
  committeeKey: 'camera_deputatilor:buget|2024',
  chamber: 'camera_deputatilor',
  name: 'Comisia pentru buget',
  legislature: '2024',
  committeeType: 'permanenta',
  sourceUrl: 'https://www.cdep.ro/co/comisii.dc?comi=1',
}

const page = (over: Record<string, unknown> = {}) => ({
  data: { pages: [{ committees: [committee], hasNextPage: false }] },
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  fetchNextPage: vi.fn(),
  hasNextPage: false,
  isFetchingNextPage: false,
  ...over,
})

/** The URL search state is the only source of truth for these filters. */
describe('committee browse URL state', () => {
  it('defaults to the CURRENT legislature (2024, not the 1990 first page)', () => {
    expect(toCommitteeQueryParams(parseCommitteeBrowseSearch({}))).toEqual({
      chamber: 'camera_deputatilor',
      legislature: '2024',
    })
  })

  it('drops the legislature filter for "all"', () => {
    expect(toCommitteeQueryParams(parseCommitteeBrowseSearch({ legislatura: 'all' }))).toEqual(
      { chamber: 'camera_deputatilor' },
    )
  })

  it('binds Camera even for "toate" — the Senate is a SEPARATE read, not a second copy', () => {
    // Unbound, this half returns both chambers and the Senate half then repeats
    // its rows: 848 committees rendered against 657 in the database.
    const search = parseCommitteeBrowseSearch({ chamber: 'all', legislatura: 'all' })
    expect(toCommitteeQueryParams(search)).toStrictEqual({ chamber: 'camera_deputatilor' })
    expect(toCommitteeQueryParams({ ...search, chamber: 'senat' })).toStrictEqual({
      chamber: 'senat',
    })
  })

  it('round-trips a chamber + legislature link', () => {
    const search = parseCommitteeBrowseSearch({ chamber: 'senat', legislatura: '2020' })
    expect(search).toEqual({ chamber: 'senat', legislatura: '2020' })
    expect(toCommitteeQueryParams(search)).toEqual({
      chamber: 'senat',
      legislature: '2020',
    })
  })

  it('ignores junk values instead of forwarding them to the API', () => {
    expect(
      parseCommitteeBrowseSearch({ chamber: 'senate', legislatura: '<script>' }),
    ).toEqual({})
  })
})

describe('ParliamentCommitteesPage', () => {
  beforeEach(() => {
    useCommitteesMock.mockReset()
    navigateMock.mockReset()
    // Camera answers with the fixture; the Senate half answers empty unless a
    // test says otherwise, so one committee on screen means one committee.
    useCommitteesMock.mockImplementation((params: unknown) =>
      (params as { chamber?: string }).chamber === 'senat'
        ? page({ data: { pages: [{ committees: [], hasNextPage: false }] } })
        : page(),
    )
  })

  it('queries the CURRENT legislature by default, bound to Camera', () => {
    render(<ParliamentCommitteesPage search={{}} />)
    expect(useCommitteesMock).toHaveBeenCalledWith(
      // Camera is bound explicitly: this read is one HALF of the browse, and an
      // unbound chamber returns Senate rows that the Senate read then repeats.
      { chamber: 'camera_deputatilor', legislature: '2024' },
      expect.objectContaining({ enabled: true }),
    )
  })

  it('asks for the Senate WITH the chosen legislature, like the Camera', () => {
    // Senate rows carry a legislature now (234 of 234 on the dev API, 9 Dec
    // 2026). Asked without one, the Senate half used to list every legislature
    // under "Legislatura 2024".
    render(<ParliamentCommitteesPage search={{ chamber: 'senat', legislatura: '2020' }} />)

    const calls = useCommitteesMock.mock.calls as unknown as ReadonlyArray<
      readonly [{ chamber?: string }, { enabled?: boolean } | undefined]
    >
    const senateCalls = calls.filter(([params]) => params.chamber === 'senat')
    expect(senateCalls).toHaveLength(1)
    expect(senateCalls[0]?.[0]).toStrictEqual({ chamber: 'senat', legislature: '2020' })
    expect(senateCalls[0]?.[1]).toMatchObject({ enabled: true })
  })

  it('switches the Camera read OFF when only the Senate is asked for', () => {
    render(<ParliamentCommitteesPage search={{ chamber: 'senat' }} />)
    const calls = useCommitteesMock.mock.calls as unknown as ReadonlyArray<
      readonly [{ chamber?: string }, { enabled?: boolean } | undefined]
    >
    const cameraCall = calls.find(([params]) => params.chamber !== 'senat')
    expect(cameraCall?.[1]).toMatchObject({ enabled: false })
  })

  it('writes a chamber change to the URL instead of local state', () => {
    render(<ParliamentCommitteesPage search={{}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Senat' }))

    expect(navigateMock).toHaveBeenCalledTimes(1)
    const arg = navigateMock.mock.calls[0]?.[0] as {
      search: () => Record<string, unknown>
      replace: boolean
    }
    expect(arg.search()).toEqual({ chamber: 'senat', legislatura: '2024' })
  })

  it('writes a legislature change to the URL', () => {
    render(<ParliamentCommitteesPage search={{ chamber: 'senat' }} />)
    fireEvent.change(screen.getByLabelText('Filtru legislatură'), {
      target: { value: 'all' },
    })

    const arg = navigateMock.mock.calls[0]?.[0] as { search: () => Record<string, unknown> }
    expect(arg.search()).toEqual({ chamber: 'senat', legislatura: 'all' })
  })

  it('offers a load-more control while the cursor has further pages', () => {
    useCommitteesMock.mockImplementation((params: unknown) =>
      (params as { chamber?: string }).chamber === 'senat'
        ? page({ data: { pages: [{ committees: [], hasNextPage: false }] } })
        : page({ hasNextPage: true }),
    )
    render(<ParliamentCommitteesPage search={{}} />)

    expect(
      screen.getByRole('button', { name: 'Încarcă mai multe comisii' }),
    ).toBeInTheDocument()
  })

  it('shows an ERROR state, not "no committees", when the read fails', () => {
    useCommitteesMock.mockImplementation(() => page({ isError: true, data: undefined }))
    render(<ParliamentCommitteesPage search={{}} />)

    expect(screen.getByText('Lista comisiilor nu a putut fi încărcată')).toBeInTheDocument()
    expect(
      screen.queryByText('Nu există comisii disponibile pentru filtrul selectat.'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reîncearcă' })).toBeInTheDocument()
  })

  it('shows the empty state only for a genuinely empty result', () => {
    useCommitteesMock.mockImplementation(() => page({ data: { pages: [{ committees: [] }] } }))
    render(<ParliamentCommitteesPage search={{}} />)

    expect(
      screen.getByText('Nicio comisie nu corespunde filtrelor'),
    ).toBeInTheDocument()
  })
})

/**
 * A directory shaped like the dev API's on 9 Dec 2026: legislature 2024 holds
 * 38 Camera rows (28 permanent, 10 special) and 33 Senate rows (23 permanent,
 * 10 joint); the Senate's 201 rows of earlier legislatures carry no type.
 * Only the Camera's earlier legislatures are trimmed to one (2020, 50 rows).
 */
const directoryRows = (
  chamber: string,
  legislature: string,
  count: number,
  committeeType?: string,
): ParliamentCommittee[] =>
  Array.from({ length: count }, (_, index) => ({
    committeeKey: `${chamber}:${legislature}:${committeeType ?? 'none'}:${String(index)}`,
    chamber,
    name: `Comisia ${chamber} ${legislature} ${committeeType ?? 'none'} ${String(index)}`,
    legislature,
    ...(committeeType ? { committeeType } : {}),
    sourceUrl: 'https://www.senat.ro/EnumComisii.aspx?Permanenta=1',
  }))

const OLDER_SENATE: ReadonlyArray<readonly [string, number]> = [
  ['1990', 1],
  ['1992', 8],
  ['1996', 10],
  ['2000', 13],
  ['2004', 11],
  ['2008', 32],
  ['2012', 35],
  ['2016', 48],
  ['2020', 43],
]

const DIRECTORY: readonly ParliamentCommittee[] = [
  ...directoryRows('camera_deputatilor', '2024', 28, 'permanent'),
  ...directoryRows('camera_deputatilor', '2024', 10, 'special'),
  ...directoryRows('camera_deputatilor', '2020', 50, 'permanent'),
  ...directoryRows('senat', '2024', 23, 'permanent'),
  ...directoryRows('senat', '2024', 10, 'joint'),
  ...OLDER_SENATE.flatMap(([legislature, count]) => directoryRows('senat', legislature, count)),
]

/**
 * Answers like the server: an absent legislature means every legislature, and
 * a legislature that is present must match. A `legislature: null` matches
 * nothing, as on the real API (0 rows on dev and production, 9 Dec 2026).
 */
const serveDirectory = (params: { chamber?: string; legislature?: string | null }) =>
  page({
    data: {
      pages: [
        {
          committees: DIRECTORY.filter(
            (row) =>
              (!params.chamber || row.chamber === params.chamber) &&
              (!('legislature' in params) || row.legislature === params.legislature),
          ),
          hasNextPage: false,
        },
      ],
    },
  })

type ReadCall = readonly [{ chamber?: string; legislature?: string | null }, { enabled?: boolean } | undefined]

describe('ParliamentCommitteesPage — one legislature for both chambers', () => {
  beforeEach(() => {
    useCommitteesMock.mockReset()
    navigateMock.mockReset()
    useCommitteesMock.mockImplementation((params: { chamber?: string }) => serveDirectory(params))
  })

  it('lists the real 2024 list by default: 71 committees, not 272', () => {
    render(<ParliamentCommitteesPage search={{}} />)

    const calls = useCommitteesMock.mock.calls as unknown as readonly ReadCall[]
    expect(calls.map(([params, options]) => [params, options?.enabled])).toEqual(
      expect.arrayContaining([
        [{ chamber: 'camera_deputatilor', legislature: '2024' }, true],
        [{ chamber: 'senat', legislature: '2024' }, true],
      ]),
    )

    // 38 Camera + 33 Senate. The Senate read without a legislature gave
    // 38 + 234 = 272, its 201 older rows under "Alte comisii".
    expect(screen.getAllByRole('listitem')).toHaveLength(71)
    expect(screen.getByRole('heading', { name: /^Comisii permanente\s*\(51\)$/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^Comisii comune\s*\(10\)$/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^Comisii speciale\s*\(10\)$/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Alte comisii/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Senatul nu publică legislatura/)).not.toBeInTheDocument()
  })

  it('reads every legislature for both chambers under "Toate legislaturile", leaving the argument out', () => {
    render(<ParliamentCommitteesPage search={{ legislatura: 'all' }} />)

    const calls = useCommitteesMock.mock.calls as unknown as readonly ReadCall[]
    const enabled = calls.filter(([, options]) => options?.enabled)
    expect(enabled.map(([params]) => params.chamber).sort()).toEqual([
      'camera_deputatilor',
      'senat',
    ])
    // Left OUT, never sent as null: `legislature: null` answers 0 rows.
    for (const [params] of calls) {
      expect(params).not.toHaveProperty('legislature')
    }
    // 88 Camera + 234 Senate; the Senate's untyped older rows keep their own group.
    expect(screen.getAllByRole('listitem')).toHaveLength(322)
    expect(screen.getByRole('heading', { name: /^Alte comisii\s*\(201\)$/ })).toBeInTheDocument()
  })
})
