import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ParliamentMember } from '@/schemas/parliament'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search }: { children: ReactNode; to: string; params?: Record<string, string>; search?: unknown }) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const own = typeof search === 'function' ? (search as (previous: object) => Record<string, string>)({}) : ((search ?? {}) as Record<string, string>)
    return <a href={`${path}?${new URLSearchParams(own).toString()}`}>{children}</a>
  },
}))
vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'ro' }))
vi.mock('./member-committees-section', () => ({ MemberCommitteesSection: () => null }))

const { MemberDetailHero } = await import('./member-detail-hero')
const { MemberOverviewTab } = await import('./member-overview-tab')

/** A deputy with no constituency: the seat of a national minority, given for the whole country. */
const deputy = (own: Partial<ParliamentMember> = {}) =>
  ({ memberId: '2:2024:6', firstName: 'Ana', lastName: 'Exemplu', chamber: 'camera', groupId: 'camera-minoritati', groupName: 'Minoritati', judetSlug: '', judetName: '', ...own }) as ParliamentMember
const pageText = () => (document.body.textContent ?? '').replace(/\s+/g, ' ')

describe("a national minority's deputy, who has no county", () => {
  it('is named as one in the header, in office and after', () => {
    const { unmount } = render(<MemberDetailHero member={deputy()} />)
    expect(pageText()).toContain('Ana Exemplu este deputat al minorităților naționale, membru al grupului Minoritati.')
    expect(pageText()).not.toContain('circumscripția')
    unmount()
    render(<MemberDetailHero member={deputy({ isCurrent: false })} />)
    expect(pageText()).toContain('Ana Exemplu a fost deputat al minorităților naționale, fost membru al grupului Minoritati.')
  })

  it('leaves no blank on the profile, and no link to a county that is not there', () => {
    render(<MemberOverviewTab member={deputy()} />)
    expect(screen.getByText('Minoritățile naționale')).toBeInTheDocument()
    expect(screen.getByText('Mandat acordat la nivel național, nu într-un județ')).toBeInTheDocument()
    expect(screen.getByText('Componența grupurilor parlamentare se poate modifica între legislaturi.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(/circumscripția|lista membrilor din/u)
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href')).filter((href) => href?.includes('judet='))).toEqual([])
  })

  it('changes nothing for a member with a county', () => {
    const { unmount } = render(<MemberDetailHero member={deputy({ judetSlug: 'cluj', judetName: 'CLUJ' })} />)
    expect(pageText()).toContain('Ana Exemplu este deputat pentru circumscripția CLUJ, membru al grupului Minoritati.')
    unmount()
    render(<MemberOverviewTab member={deputy({ judetSlug: 'cluj', judetName: 'CLUJ' })} />)
    expect(screen.getByText('deputat ales pentru circumscripția CLUJ')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'lista membrilor din CLUJ' })).toHaveAttribute('href', '/parlament/grupuri?judet=cluj')
  })
})

describe('an unaffiliated member, who is in no group', () => {
  const senator = (own: Partial<ParliamentMember> = {}) => deputy({ memberId: '1:2024:76', chamber: 'senat', groupId: 'neafiliati-senat', groupName: 'Neafiliati', judetSlug: 'ilfov', judetName: 'ILFOV', ...own })

  it('is called unaffiliated in the header, in office and after, with no link to a group', () => {
    const { unmount } = render(<MemberDetailHero member={senator()} />)
    expect(pageText()).toContain('Ana Exemplu este senator pentru circumscripția ILFOV, neafiliat.')
    expect(pageText()).not.toMatch(/membru al grupului|Neafiliati/u)
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/parlament/grupuri?judet=ilfov'])
    unmount()
    render(<MemberDetailHero member={senator({ chamber: 'camera', groupId: 'neafiliati-camera_deputatilor', groupName: 'Neafiliaţi', isCurrent: false })} />)
    expect(pageText()).toContain('Ana Exemplu a fost deputat pentru circumscripția ILFOV, neafiliat.')
  })

  it('has a career card that says so, in office and after, and leads to no group page', () => {
    const { unmount } = render(<MemberOverviewTab member={senator()} />)
    expect(screen.getByText('Neafiliat')).toBeInTheDocument()
    expect(screen.getByText('Nu face parte dintr-un grup parlamentar')).toBeInTheDocument()
    expect(pageText()).not.toMatch(/[Mm]embru al grupului|Neafiliati/u)
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href')).filter((href) => href?.includes('neafiliat'))).toEqual([])
    unmount()
    const after = render(<MemberOverviewTab member={senator({ isCurrent: false })} />)
    expect(screen.getByText('Nu făcea parte dintr-un grup parlamentar')).toBeInTheDocument()
    expect(screen.getAllByText('Legislatura 2024–2028')).toHaveLength(2)
    expect(screen.queryByText('Prezent')).not.toBeInTheDocument()
    after.unmount()
    render(<MemberOverviewTab member={senator({ groupId: 'pnl-senat', groupName: 'PNL' })} />)
    expect(screen.getByRole('link', { name: /PNL.*Membru al grupului parlamentar/u })).toHaveAttribute('href', '/parlament/grupuri/pnl-senat?')
  })

  it("is called unaffiliated on a national minority's seat too", () => {
    const seat = { groupId: 'neafiliati-camera_deputatilor', groupName: 'Neafiliaţi' }
    const { unmount } = render(<MemberDetailHero member={deputy(seat)} />)
    expect(pageText()).toContain('Ana Exemplu este deputat al minorităților naționale, neafiliat.')
    unmount()
    render(<MemberDetailHero member={deputy({ ...seat, isCurrent: false })} />)
    expect(pageText()).toContain('Ana Exemplu a fost deputat al minorităților naționale, neafiliat.')
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe("a member's group link", () => {
  const groupLinks = () => screen.getAllByRole('link').map((link) => link.getAttribute('href')).filter((href) => href?.startsWith('/parlament/grupuri/'))

  it("opens the group in the member's own term, from the header and from the career card", () => {
    const past = deputy({ memberId: '2:2016:33', groupId: 'psd-camera_deputatilor', groupName: 'PSD', judetSlug: 'cluj', judetName: 'CLUJ', isCurrent: false })
    const { unmount } = render(<MemberDetailHero member={past} />)
    expect(groupLinks()).toEqual(['/parlament/grupuri/psd-camera_deputatilor?legislatura=2016'])
    unmount()
    const seat = render(<MemberDetailHero member={{ ...past, judetSlug: '', judetName: '' }} />)
    expect(groupLinks()).toEqual(['/parlament/grupuri/psd-camera_deputatilor?legislatura=2016'])
    seat.unmount()
    render(<MemberOverviewTab member={past} />)
    expect(groupLinks()).toEqual(['/parlament/grupuri/psd-camera_deputatilor?legislatura=2016'])
  })

  it('stays the plain address for a mandate of the latest term, ended or not', () => {
    render(<MemberDetailHero member={deputy({ isCurrent: false, judetSlug: 'cluj', judetName: 'CLUJ' })} />)
    expect(groupLinks()).toEqual(['/parlament/grupuri/camera-minoritati?'])
  })
})
