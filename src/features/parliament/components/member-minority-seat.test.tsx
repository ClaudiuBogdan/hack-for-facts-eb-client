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
