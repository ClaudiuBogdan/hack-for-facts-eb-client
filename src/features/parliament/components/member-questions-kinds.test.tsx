import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ParliamentMember } from '@/schemas/parliament'
import { mapMemberProfile } from '../api/graphql/parliament-mappers'

vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'ro' }))
const read = vi.hoisted(() => ({ data: undefined as unknown }))
vi.mock('../hooks/use-parliament-data', () => ({ useParliamentMemberProfile: () => ({ data: read.data, isPending: false, isError: false, refetch: vi.fn() }) }))

const { MemberIntereseTab } = await import('./member-interese-tab')
const { MemberIntrebariTab } = await import('./member-intrebari-tab')

const KINDS = ['political_declaration', 'question', 'interpellation', 'interpellation_pm', 'question_or_interpellation', 'un_tip_nou', null]
/** A member as the API serves them: one entry of each kind it can hold, and one it does not name. */
function show(chamber: 'senat' | 'camera', total: number, kinds: readonly (string | null)[] = KINDS, declaredOn: readonly string[] = []) {
  const member = { memberId: chamber === 'senat' ? '1:2024:1' : '2:2024:1', firstName: 'Ion', lastName: 'Popescu', chamber } as unknown as ParliamentMember
  read.data = mapMemberProfile({
    mandateKey: member.memberId,
    fullName: 'Popescu Ion',
    constituencyName: null,
    legislature: '2024',
    controlItems: { total, items: kinds.map((controlType, index) => ({ itemKey: `q-${index}`, controlType, title: `Titlul ${index}`, itemDate: '2026-11-12' })) },
    declarations: declaredOn.map((declarationDate) => ({ declarationType: 'interese', declarationDate, label: null, fileUrl: 'https://www.cdep.ro/d/1.pdf' })),
  })
  return member
}
const rows = () => screen.getAllByText(/Depusă/u).map((row) => row.textContent)
const line = (start: RegExp) => screen.getByText((_, element) => element?.tagName === 'P' && start.test(element.textContent ?? '')).textContent

describe('the questions tab names what it lists', () => {
  it('says of each entry what it is, and nothing of a kind it does not know', () => {
    render(<MemberIntrebariTab member={show('senat', 7)} />)
    expect(rows()).toEqual([
      'Declarație politică · Depusă 12 noiembrie 2026',
      'Întrebare · Depusă 12 noiembrie 2026',
      'Interpelare · Depusă 12 noiembrie 2026',
      'Interpelare adresată prim-ministrului · Depusă 12 noiembrie 2026',
      'Întrebare sau interpelare · Depusă 12 noiembrie 2026',
      'Depusă 12 noiembrie 2026',
      'Depusă 12 noiembrie 2026',
    ])
  })

  it('counts a senator’s entries as records, for the Senate lists political statements with the questions', () => {
    const { rerender } = render(<MemberIntrebariTab member={show('senat', 36)} />)
    expect(line(/^Se afișează/u)).toBe('Se afișează cele mai recente 7 din 36 de înregistrări: întrebări, interpelări sau declarații politice.')
    expect(line(/^Întrebările și/u)).toBe('Întrebările și interpelările adresate de Ion Popescu instituțiilor responsabile și declarațiile sale politice.')
    rerender(<MemberIntrebariTab member={show('senat', 7)} />)
    expect(line(/^7/u)).toBe('7 înregistrări: întrebări, interpelări sau declarații politice.')
    rerender(<MemberIntrebariTab member={show('senat', 1, ['question'])} />)
    expect(line(/^1/u)).toBe('1 înregistrare: întrebare, interpelare sau declarație politică.')
  })

  it('leaves a deputy’s count and line as they are', () => {
    render(<MemberIntrebariTab member={show('camera', 36, ['question', 'interpellation'])} />)
    expect(line(/^Se afișează/u)).toBe('Se afișează cele mai recente 2 din 36 de întrebări și interpelări înregistrate.')
    expect(line(/^Întrebările și/u)).toBe('Întrebările și interpelările adresate de Ion Popescu instituțiilor responsabile.')
    expect(rows()).toEqual(['Întrebare · Depusă 12 noiembrie 2026', 'Interpelare · Depusă 12 noiembrie 2026'])
  })
})

it('says up to which day the declarations go, and why, over a list and over an empty one', () => {
  const words = 'Aici apar declarațiile publicate până la 12 iunie 2025; de atunci, Camera Deputaților și Senatul nu mai sunt obligate să le publice pe site-urile lor.'
  const { rerender } = render(<MemberIntereseTab member={show('camera', 0, [], ['2025-06-11'])} />)
  expect(screen.getByText(words).compareDocumentPosition(screen.getByText(/^Înregistrată 11 iunie 2025/u))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  rerender(<MemberIntereseTab member={show('senat', 0, [])} />)
  expect(screen.getByText(words)).toBeInTheDocument()
})

it('says of an empty list of declarations what we know: that our data holds none', () => {
  render(<MemberIntereseTab member={show('senat', 0, [])} />)
  expect(screen.getByText('Nu am găsit declarații ale acestui parlamentar în datele noastre.')).toBeInTheDocument()
  expect(screen.queryByText(/Nu există declarații/u)).not.toBeInTheDocument()
})
