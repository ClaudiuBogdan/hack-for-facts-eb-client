import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    params,
    to,
  }: {
    children: ReactNode
    params?: Record<string, string>
    to?: string
  }) => (
    <a
      href={Object.entries(params ?? {}).reduce(
        (path, [key, value]) => path.replace(`$${key}`, value),
        to ?? '',
      )}
    >
      {children}
    </a>
  ),
}))

const { VoteRelatedBillsCard } = await import('./vote-related-bills-card')

const link = (over: Record<string, unknown> = {}) => ({
  billId: 'senat:334-2026',
  billNumber: 'L334/2026',
  billTitle: 'Propunere legislativă pentru modificarea Legii 189/2021',
  role: 'final_adoption',
  ...over,
})

describe('VoteRelatedBillsCard — naming the bill instead of pointing at it', () => {
  it('leads with the chamber’s own reference and keeps the title under it', () => {
    // What stood here before was the static string "Vezi proiectul de lege" —
    // the reader had to click to learn which bill the division belonged to.
    render(<VoteRelatedBillsCard chamber="senat" links={[link()]} outcome="adoptat" />)
    expect(screen.getByRole('link', { name: 'L334/2026' })).toBeInTheDocument()
    expect(
      screen.getByText('Propunere legislativă pentru modificarea Legii 189/2021'),
    ).toBeInTheDocument()
  })

  it('falls back to the title, and only then to the generic label', () => {
    render(<VoteRelatedBillsCard chamber="senat" links={[link({ billNumber: undefined })]} outcome="adoptat" />)
    expect(
      screen.getByRole('link', {
        name: 'Propunere legislativă pentru modificarea Legii 189/2021',
      }),
    ).toBeInTheDocument()

    render(
      <VoteRelatedBillsCard
        chamber="senat"
        links={[link({ billNumber: undefined, billTitle: undefined })]}
        outcome="adoptat"
      />,
    )
    expect(screen.getByRole('link', { name: 'Vezi proiectul de lege' })).toBeInTheDocument()
  })

  const PLX = { billId: '21740', billNumber: 'PL-x 264/2024', billTitle: 'Proiect de lege X', dossierBillIds: ['21740', 'senat:185-2024'] }
  const SENATE = { billId: 'senat:185-2024', billNumber: 'L185/2024', billTitle: 'Proiect de lege X', dossierBillIds: ['senat:185-2024', '21740'] }

  it.each([
    ['senat', 'L185/2024', '/parlament/proiecte/senat:185-2024'],
    ['camera', 'PL-x 264/2024', '/parlament/proiecte/21740'],
    ['comun', 'PL-x 264/2024', '/parlament/proiecte/21740'],
  ] as const)('counts a bill held as two records once, under the number of the chamber that voted (%s)', (chamber, number, href) => {
    render(<VoteRelatedBillsCard chamber={chamber} links={[link({ ...PLX, role: 'unknown' }), link({ ...SENATE, role: 'final_adoption' })]} outcome="adoptat" />)
    expect(screen.getByText('Vot asociat proiectului de lege')).toBeInTheDocument()
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByRole('link', { name: number })).toHaveAttribute('href', href)
    // The role stands if either record has it.
    expect(screen.getByText('Vot final')).toBeInTheDocument()
  })

  it.each([
    // The two records name opposite motions: the vote's own subject decides between them.
    ['final_rejection', 'final_adoption', 'Vot final adoptare', 'adoptat', 'Vot final'],
    ['final_rejection', 'final_adoption', 'Vot final adoptare', 'respins', 'Vot final · Respins'],
    ['final_adoption', 'final_rejection', 'Raport de respingere', 'adoptat', 'Vot final'],
    // Where it says nothing, a final vote stays one and no verdict is given.
    ['final_adoption', 'final_rejection', undefined, 'respins', 'Vot final'],
  ] as const)('keeps „Vot final" when the records disagree (%s beside %s, „%s", %s)', (own, other, voteSubject, outcome, badge) => {
    render(<VoteRelatedBillsCard chamber="camera" links={[link({ ...PLX, role: own }), link({ ...SENATE, role: other })]} outcome={outcome} {...(voteSubject && { voteSubject })} />)
    expect(screen.getByText(badge)).toBeInTheDocument()
  })

  it.each([
    ['unknown', undefined],
    // A final role the vote's own subject contradicts says nothing either.
    ['final_rejection', 'Vot final adoptare'],
  ] as const)('keeps what only the other record says of the vote (%s)', (own, voteSubject) => {
    render(<VoteRelatedBillsCard chamber="camera" links={[link({ ...PLX, role: own }), link({ ...SENATE, role: 'amendment' })]} outcome="adoptat" {...(voteSubject && { voteSubject })} />)
    expect(screen.getByText('Amendament')).toBeInTheDocument()
  })

  it('takes a number the voting chamber’s record lacks from the other one', () => {
    render(<VoteRelatedBillsCard chamber="senat" links={[link(PLX), link({ ...SENATE, billNumber: undefined, billTitle: undefined })]} outcome="adoptat" />)
    expect(screen.getByRole('link', { name: 'PL-x 264/2024' })).toHaveAttribute('href', '/parlament/proiecte/senat:185-2024')
    expect(screen.getByText('Proiect de lege X')).toBeInTheDocument()
  })

  it('keeps two different bills, one of them held twice', () => {
    render(<VoteRelatedBillsCard chamber="camera" links={[link(PLX), link({ billId: '999', billNumber: 'PL-x 9/2024', dossierBillIds: ['999'] }), link(SENATE)]} outcome="adoptat" />)
    expect(screen.getByText('Vot asociat mai multor proiecte de lege')).toBeInTheDocument()
    expect(screen.getAllByRole('link').map((each) => each.textContent)).toEqual(['PL-x 264/2024', 'PL-x 9/2024'])
  })

  it('shows BOTH bills when a division was linked to two', () => {
    render(
      <VoteRelatedBillsCard
        chamber="senat"
        links={[link(), link({ billId: 'cdep:518-2026', billNumber: 'PL-x 518/2026' })]}
        outcome="adoptat"
      />,
    )
    expect(screen.getByText('Vot asociat mai multor proiecte de lege')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'L334/2026' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'PL-x 518/2026' })).toBeInTheDocument()
  })

  it('renders nothing when the server resolved no edge', () => {
    const { container } = render(<VoteRelatedBillsCard chamber="senat" links={[]} outcome="adoptat" />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('VoteRelatedBillsCard — the verdict is the motion AND the result', () => {
  it('reads a DEFEATED adoption motion as a rejection', () => {
    // senat:DE89A4FC on L334/2026: 7 pentru, 49 contra, 44 abțineri. The role is
    // final_adoption because the MOTION was to adopt; the outcome is what says
    // it failed. Role alone put "Adoptat" over that tally.
    render(<VoteRelatedBillsCard chamber="senat" links={[link()]} outcome="respins" />)
    expect(screen.getByText('Vot final · Respins')).toBeInTheDocument()
  })

  it('claims no verdict for a motion that carried on the counts', () => {
    // Clearing a simple majority is not clearing the absolute one an organic law
    // needs. cdep:33731 carried 164–60 and officially FAILED.
    render(
      <VoteRelatedBillsCard chamber="senat" links={[link({ role: 'final_rejection' })]} outcome="adoptat" />,
    )
    expect(screen.getByText('Vot final')).toBeInTheDocument()
    expect(screen.queryByText(/Adoptat|Respins/)).not.toBeInTheDocument()
  })

  it('names the chamber NOWHERE — the breadcrumb and hero already do', () => {
    // A Romanian bill is voted finally in EACH chamber, so a placeholder chamber
    // here would be worse than none at all.
    render(<VoteRelatedBillsCard chamber="senat" links={[link()]} outcome="adoptat" />)
    expect(screen.queryByText('Senat')).not.toBeInTheDocument()
    expect(screen.queryByText('Camera Deputaților')).not.toBeInTheDocument()
  })
})
