import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ParliamentMember } from '@/schemas/parliament'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search }: { children: ReactNode; to: string; params?: Record<string, string>; search?: unknown }) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const own = typeof search === 'function' ? (search as (previous: object) => Record<string, string>)({ lang: 'en', q: 'x' }) : {}
    return <a href={`${path}?${new URLSearchParams(own).toString()}`}>{children}</a>
  },
}))
vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'ro' }))
vi.mock('./member-committees-section', () => ({ MemberCommitteesSection: () => null }))

const { MemberAlegeriTab } = await import('./member-alegeri-tab')
const { MemberOverviewTab } = await import('./member-overview-tab')

const member = (own: Partial<ParliamentMember> = {}) =>
  ({ memberId: '2:2024:7', firstName: 'Ion', lastName: 'Popescu', chamber: 'camera', groupId: 'g-1', groupName: 'PNL', judetSlug: 'cluj', judetName: 'CLUJ', ...own }) as ParliamentMember

describe("a member's elections", () => {
  it.each([
    ['a county', {}, 'Rezultatele alegerilor din 1 decembrie 2024: Camera Deputaților, județul Cluj', 'contest/ro:parliamentary:2024:2024-12-01:chamber:county:CJ'],
    ['Bucharest', { memberId: '1:2020:7', chamber: 'senat', judetSlug: 'bucuresti' }, 'Rezultatele alegerilor din 6 decembrie 2020: Senat, București', 'contest/ro:parliamentary:2020:2020-12-06:senate:county:B'],
    ['the diaspora', { judetSlug: 'diaspora' }, 'Rezultatele alegerilor din 1 decembrie 2024: Camera Deputaților, diaspora', 'contest/ro:parliamentary:2024:2024-12-01:chamber:diaspora'],
    ['a minority seat', { judetSlug: '', judetName: '' }, 'Mandatele minorităților naționale la alegerile din 1 decembrie 2024', 'contest/ro:parliamentary:2024:2024-12-01:chamber:national'],
    ['a year with no county results', { memberId: '2:2016:7' }, 'Alegerile parlamentare din 2016', 'ro:parliamentary:2016'],
    ['the partial election', { memberId: '1:2012:177', chamber: 'senat', judetSlug: 'bucuresti' }, 'Alegerile parlamentare parțiale din 2014', 'ro:parliamentary:2014'],
  ] as const)('%s: the section and the profile lead to the same page, in the language of this one', (_, own, name, path) => {
    const section = render(<MemberAlegeriTab member={member(own)} />)
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', `/alegeri/${path}?lang=en`)
    section.unmount()
    render(<MemberOverviewTab member={member(own)} />)
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', `/alegeri/${path}?lang=en`)
  })

  it('claims nothing it does not have, and draws no empty box for a key that names no election', () => {
    const { container } = render(<MemberAlegeriTab member={member({ memberId: 'dep-001' })} />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(container.querySelector('.border-2')).toBeNull()
  })

  it("says that the votes are the parties', and explains a seat with no county", () => {
    const { unmount } = render(<MemberAlegeriTab member={member()} />)
    // True for every year: in 2008 and 2012 members were elected one by one, not from lists.
    expect(screen.getByText(/^Rezultatele de pe site arată voturile pe partide/u)).toHaveTextContent('Nu avem voturile fiecărui parlamentar în parte.')
    expect(screen.queryByText(/nu este încă publicat|Voturi obținute|Procent/u)).toBeNull()
    expect(screen.queryByText(/minorităților naționale primesc/u)).toBeNull()
    unmount()
    render(<MemberAlegeriTab member={member({ judetSlug: '', judetName: '' })} />)
    expect(screen.getByText(/minorităților naționale primesc mandatul la nivel național/u)).toBeInTheDocument()
  })
})
