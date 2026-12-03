import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { parseChallengeEntityFaqContent } from './challenge-entity-faq-content'
import { ChallengeEntityFaqSection } from './challenge-entity-faq-section'

describe('ChallengeEntityFaqSection', () => {
  it('renders the romanian faq content', () => {
    render(<ChallengeEntityFaqSection locale="ro" inflationAdjusted={false} />)

    expect(screen.getByText('Întrebări frecvente')).toBeInTheDocument()
    expect(
      screen.getByText(/sursa datelor și cum ar trebui citite cifrele/i),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'De unde vin datele din această pagină?',
      }),
    ).toBeInTheDocument()
  })

  it('renders the english faq content', () => {
    render(<ChallengeEntityFaqSection locale="en" inflationAdjusted={false} />)

    expect(screen.getByText('Frequently asked questions')).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'Where does the data on this page come from?',
      }),
    ).toBeInTheDocument()
  })

  it('starts collapsed and expands an answer on click', () => {
    render(<ChallengeEntityFaqSection locale="en" inflationAdjusted={false} />)

    expect(
      screen.queryByText(/budget execution reports published through/i),
    ).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Where does the data on this page come from?',
      }),
    )

    expect(
      screen.getByText(/budget execution reports published through/i),
    ).toBeInTheDocument()
  })

  it('renders multiple answer paragraphs when expanded', () => {
    render(<ChallengeEntityFaqSection locale="ro" inflationAdjusted={false} />)

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Care este diferența dintre execuția agregată și execuția detaliată?',
      }),
    )

    expect(
      screen.getByText(/arată separat ce a raportat fiecare instituție/i),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/adună la un loc primăria și instituțiile subordonate/i),
    ).toBeInTheDocument()
  })

  it('hides the inflation faq item when inflation adjustment is disabled', () => {
    render(<ChallengeEntityFaqSection locale="ro" inflationAdjusted={false} />)

    expect(
      screen.queryByRole('button', {
        name: 'Ce înseamnă valorile ajustate cu inflația?',
      }),
    ).not.toBeInTheDocument()
  })

  it('shows the inflation faq item when inflation adjustment is enabled', () => {
    render(<ChallengeEntityFaqSection locale="ro" inflationAdjusted />)

    expect(
      screen.getByRole('button', {
        name: 'Ce înseamnă valorile ajustate cu inflația?',
      }),
    ).toBeInTheDocument()
  })

  it('says totals include transfers between institutions, in both languages', () => {
    const { unmount } = render(<ChallengeEntityFaqSection locale="ro" inflationAdjusted={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Totalurile pot include dublări?' }))
    expect(screen.getByText(/Totalurile includ transferurile dintre instituții/)).toBeInTheDocument()
    expect(screen.queryByText(/eliminăm transferurile/)).not.toBeInTheDocument()
    unmount()

    render(<ChallengeEntityFaqSection locale="en" inflationAdjusted={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Can totals include double counting?' }))
    expect(screen.getByText(/Totals include transfers between institutions/)).toBeInTheDocument()
    expect(screen.queryByText(/remove transfers/)).not.toBeInTheDocument()
  })

  it('links the population source to our INS dataset page, in the same tab', () => {
    render(<ChallengeEntityFaqSection locale="ro" inflationAdjusted={false} />)
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Ce populație folosiți în partea de sus a paginii și la calculele per capita?',
      }),
    )

    const link = screen.getByRole('link', { name: 'Sursa INS' })
    expect(link).toHaveAttribute('href', '/ins/seturi/POP107D')
    expect(link).not.toHaveAttribute('target')
  })

  it('accepts a site path as a source but not a protocol-relative one', () => {
    const withSource = (href: string) => ({
      ro: { title: 'T', items: [{ id: 'a', question: 'Q', answerParagraphs: ['P'], source: { label: 'L', href } }] },
      en: { title: 'T', items: [] },
    })
    const parse = (href: string) => parseChallengeEntityFaqContent(withSource(href), 'ro', { inflationAdjusted: false })

    expect(parse('/ins/seturi/POP107D').items[0]?.source?.href).toBe('/ins/seturi/POP107D')
    expect(parse('https://example.org/a').items[0]?.source?.href).toBe('https://example.org/a')
    expect(parse('//example.org/a').items).toEqual([])
  })

  it('falls back safely when faq content is malformed', () => {
    const fallbackContent = parseChallengeEntityFaqContent(
      { ro: { title: 'Broken' } },
      'en',
      { inflationAdjusted: false },
    )

    expect(fallbackContent.title).toBe('Frequently asked questions')
    expect(fallbackContent.items).toEqual([])
  })
})
