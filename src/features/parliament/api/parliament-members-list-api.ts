/**
 * The Parlamentari list's reads (`/parlament/grupuri`, 9 Dec 2026): the live API, or the fixtures in mock mode
 * (loaded on demand, as the main facade does). Components read them through `use-parliament-members-list.ts`.
 *
 * Live: server PR 1's `parliamentSeats` (every current seat, one read) and `parliamentConstituencies`, and a page of
 * `parliamentMembers` whose filter takes the address's group ids and county slugs as they are (the server matches a
 * group by id or name and a county by its folded name), so no lookup comes first.
 */
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { resolveGroupColor } from '../lib/group-colors'
import { foldSlug } from '../lib/text-fold'
import { isParliamentMockEnabled } from '../lib/mock-mode'
import {
  MEMBERS_LIST_PAGE_SIZE,
  type MembersListChamber,
  type MembersListConstituency,
  type MembersListPage,
  type MembersListQuery,
  type MembersListRow,
  type MembersListSeat,
} from '../lib/members-list-state'
import { deriveGroupId, LATEST_LEGISLATURE, toGraphqlChamber } from './graphql/parliament-translate'
import {
  PARLIAMENT_CONSTITUENCIES_QUERY,
  PARLIAMENT_MEMBERS_LIST_QUERY,
  PARLIAMENT_SEATS_QUERY,
  parliamentConstituenciesResponseSchema,
  parliamentMembersListResponseSchema,
  parliamentSeatsResponseSchema,
} from './graphql/parliament-members-list-queries'

const loadParliamentMocks = () => import('./parliament-api.mock')

function memberChamber(chamber: string | null): MembersListChamber | null {
  if (chamber === 'camera_deputatilor') return 'camera'
  if (chamber === 'senat') return 'senat'
  return null
}

const colorOf = (groupId: string, groupName: string): string => resolveGroupColor({ groupId, name: groupName })

const constituencyOf = (name: string | null | undefined): string | null => (name?.trim() ? name.trim() : null)

// ── live ─────────────────────────────────────────────────────────────────

async function fetchSeatsLive(): Promise<readonly MembersListSeat[]> {
  const data = await graphqlQuery<unknown>(PARLIAMENT_SEATS_QUERY, { legislature: LATEST_LEGISLATURE }, { operationName: 'ParliamentSeats' })
  const rows = parliamentSeatsResponseSchema.parse(data).parliamentSeats ?? []
  return rows.flatMap((row) => {
    const chamber = memberChamber(row.chamber)
    // A seat with no chamber or no group cannot be placed in a chamber's picture; none is served today.
    if (!chamber || !row.groupId) return []
    const groupName = row.groupName?.trim() ?? ''
    return [
      {
        memberId: row.mandateKey,
        fullName: row.fullName?.trim() ?? '',
        chamber,
        groupId: row.groupId,
        groupName,
        constituencyName: constituencyOf(row.constituencyName),
        color: colorOf(row.groupId, groupName),
      },
    ]
  })
}

async function fetchConstituenciesLive(): Promise<readonly MembersListConstituency[]> {
  const data = await graphqlQuery<unknown>(PARLIAMENT_CONSTITUENCIES_QUERY, { legislature: LATEST_LEGISLATURE }, { operationName: 'ParliamentConstituencies' })
  const rows = parliamentConstituenciesResponseSchema.parse(data).parliamentConstituencies ?? []
  return rows.flatMap((row) => {
    const chamber = memberChamber(row.chamber)
    const name = row.name.trim()
    if (!chamber || !name) return []
    return [{ name, slug: foldSlug(name), chamber, seats: row.seats, mandates: row.mandates }]
  })
}

function membersFilter(query: MembersListQuery) {
  return {
    legislature: { eq: LATEST_LEGISLATURE },
    ...(query.chamber ? { chamber: { eq: toGraphqlChamber(query.chamber) } } : {}),
    ...(query.grup.length > 0 ? { group: { in: [...query.grup] } } : {}),
    ...(query.judet.length > 0 ? { judet: { in: [...query.judet] } } : {}),
    ...(query.q ? { q: { contains: query.q } } : {}),
  }
}

async function fetchMembersListLive(query: MembersListQuery): Promise<MembersListPage> {
  const data = await graphqlQuery<unknown>(
    PARLIAMENT_MEMBERS_LIST_QUERY,
    { filter: membersFilter(query), page: query.page, pageSize: MEMBERS_LIST_PAGE_SIZE },
    { operationName: 'ParliamentMembersList' },
  )
  const { total, totalEstimated, members } = parliamentMembersListResponseSchema.parse(data).parliamentMembers
  const totalPages = Math.max(1, Math.ceil(total / MEMBERS_LIST_PAGE_SIZE))
  return {
    // In the server's order (by name as published): the same order across pages.
    rows: members.flatMap((member) => {
      const chamber = memberChamber(member.chamber)
      if (!chamber) return []
      const groupName = member.groupName?.trim() ?? ''
      const groupId = groupName ? deriveGroupId(groupName, toGraphqlChamber(chamber)) : ''
      return [
        {
          memberId: member.mandateKey,
          fullName: member.fullName?.trim() ?? '',
          chamber,
          groupId,
          groupName,
          constituencyName: constituencyOf(member.constituencyName),
          isCurrent: member.isCurrent,
          color: colorOf(groupId, groupName),
        },
      ]
    }),
    total,
    totalEstimated,
    page: Math.min(query.page, totalPages),
    totalPages,
  }
}

// ── mock mode (the fixtures' members, shaped as the live reads) ──────────────

async function mockMembers() {
  const { fetchParliamentMembersMock } = await loadParliamentMocks()
  return (await fetchParliamentMembersMock({ pageSize: 1000 })).members
}

const mockFullName = (member: { readonly firstName: string; readonly lastName: string }): string => `${member.lastName} ${member.firstName}`.trim()

async function fetchSeatsMock(): Promise<readonly MembersListSeat[]> {
  return (await mockMembers())
    .filter((member) => member.isCurrent !== false)
    .map((member) => ({
      memberId: member.memberId,
      fullName: mockFullName(member),
      chamber: member.chamber,
      groupId: member.groupId,
      groupName: member.groupName,
      constituencyName: constituencyOf(member.judetName),
      color: colorOf(member.groupId, member.groupName),
    }))
}

async function fetchConstituenciesMock(): Promise<readonly MembersListConstituency[]> {
  const byKey = new Map<string, MembersListConstituency>()
  for (const member of await mockMembers()) {
    const name = constituencyOf(member.judetName)
    if (!name) continue
    const key = `${member.chamber}|${name}`
    const known = byKey.get(key)
    const seat = member.isCurrent === false ? 0 : 1
    byKey.set(key, { name, slug: foldSlug(name), chamber: member.chamber, seats: (known?.seats ?? 0) + seat, mandates: (known?.mandates ?? 0) + 1 })
  }
  return [...byKey.values()].sort((left, right) => left.name.localeCompare(right.name, 'ro'))
}

async function fetchMembersListMock(query: MembersListQuery): Promise<MembersListPage> {
  const { fetchParliamentMembersMock } = await loadParliamentMocks()
  const page = await fetchParliamentMembersMock({
    ...(query.q ? { q: query.q } : {}),
    ...(query.chamber ? { chamber: query.chamber } : {}),
    ...(query.grup.length > 0 ? { grup: [...query.grup] } : {}),
    ...(query.judet.length > 0 ? { judet: [...query.judet] } : {}),
    page: query.page,
    pageSize: MEMBERS_LIST_PAGE_SIZE,
  })
  return {
    rows: page.members.map((member): MembersListRow => ({
      memberId: member.memberId,
      fullName: mockFullName(member),
      chamber: member.chamber,
      groupId: member.groupId,
      groupName: member.groupName,
      constituencyName: constituencyOf(member.judetName),
      isCurrent: member.isCurrent !== false,
      color: colorOf(member.groupId, member.groupName),
    })),
    total: page.total,
    totalEstimated: false,
    page: page.page,
    totalPages: page.totalPages,
  }
}

// ── the facade ───────────────────────────────────────────────────────────

export function fetchParliamentSeats(): Promise<readonly MembersListSeat[]> {
  return isParliamentMockEnabled() ? fetchSeatsMock() : fetchSeatsLive()
}

export function fetchParliamentConstituencies(): Promise<readonly MembersListConstituency[]> {
  return isParliamentMockEnabled() ? fetchConstituenciesMock() : fetchConstituenciesLive()
}

export function fetchParliamentMembersList(query: MembersListQuery): Promise<MembersListPage> {
  return isParliamentMockEnabled() ? fetchMembersListMock(query) : fetchMembersListLive(query)
}
