import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentMember } from '@/schemas/parliament'
import { mapMemberInitiatives, mapMemberProfile } from '../api/graphql/parliament-mappers'

vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'ro' }))
vi.mock('@/components/auth/use-paging-gate', () => ({ usePagingGate: () => 'none', useHoldLaterPage: () => undefined }))

const reads = vi.hoisted(() => ({ profile: undefined as unknown, initiatives: undefined as unknown }))
const answered = (data: unknown) => ({ data, isLoading: false, isPending: data === undefined, isError: false, error: null, refetch: vi.fn() })
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentMemberProfile: () => answered(reads.profile),
  useParliamentMemberInitiatives: () => answered(reads.initiatives),
}))

const { MemberInitiativeTab } = await import('./member-initiative-tab')
const { MemberIntereseTab } = await import('./member-interese-tab')
const { MemberIntrebariTab } = await import('./member-intrebari-tab')

const member = { memberId: '1:2024:1', firstName: 'Ion', lastName: 'Popescu', chamber: 'senat' } as unknown as ParliamentMember
/** A winter day: Romania is two hours ahead of UTC then, not three, so a day read as an instant falls on the day before. */
const DAY = '2026-02-25'

/** The API's own day, through the mappers, as the three tabs print it. */
describe('the day of a record on a member page', () => {
  beforeEach(() => {
    reads.profile = mapMemberProfile({
      mandateKey: member.memberId,
      fullName: 'Popescu Ion',
      constituencyName: null,
      legislature: '2024',
      controlItems: { total: 1, items: [{ itemKey: 'q-1', controlType: 'question', title: 'O întrebare', itemDate: DAY }] },
      declarations: [{ declarationType: 'interese', declarationDate: DAY, label: null, fileUrl: 'https://www.cdep.ro/d/1.pdf' }],
    })
    reads.initiatives = mapMemberInitiatives(
      member.memberId,
      { total: 1, initiatives: [{ initiativeKey: 'i-1', billKey: null, title: 'O inițiativă', registrationDate: DAY, status: null, promulgatedLawNumber: null, promulgatedLawYear: null }] },
      1,
      10,
    )
  })

  it('is the day the source gives, on questions, declarations and initiatives', () => {
    const questions = render(<MemberIntrebariTab member={member} />)
    expect(screen.getByText('Întrebare · Depusă 25 februarie 2026')).toBeInTheDocument()
    questions.unmount()

    const declarations = render(<MemberIntereseTab member={member} />)
    expect(screen.getByText(/^Înregistrată 25 februarie 2026/u)).toBeInTheDocument()
    declarations.unmount()

    render(<MemberInitiativeTab member={member} />)
    expect(screen.getByText('Înregistrată 25 februarie 2026')).toBeInTheDocument()
  })
})

/** No connection when the tab is opened: the first read is pending, though nothing is loading. */
it.each([
  ['questions', MemberIntrebariTab, 'Întrebări și interpelări'],
  ['declarations', MemberIntereseTab, 'Declarații de interese'],
])('a first read that is paused is not a member without %s: the tab keeps its heading and says it waits', (_name, Tab, title) => {
  reads.profile = undefined
  render(<Tab member={member} />)
  expect(screen.queryByText(/Nu există/u)).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: title })).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Se încarcă')
})
