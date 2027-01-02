import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  ParliamentBillDetailSchema,
  type ParliamentAiBillMetadata,
  type ParliamentBillDetail,
} from '@/schemas/parliament'

// BillDetailsTab renders TanStack <Link>s; stub the router to a plain anchor so
// the component can render without a RouterProvider (mirrors other unit tests).
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    ...rest
  }: {
    children: React.ReactNode
    to?: string
    params?: Record<string, string>
    search?: (previous: Record<string, unknown>) => Record<string, unknown>
  }) => {
    const href = Object.entries(params ?? {}).reduce(
      (acc, [key, value]) => acc.replace(`$${key}`, value),
      to ?? '',
    )
    return (
      <a href={search?.({ lang: 'en' }).lang === 'en' ? `${href}?lang=en` : href} {...(rest as Record<string, unknown>)}>
        {children}
      </a>
    )
  },
}))
// The bill tab reads vote summaries via sync getters; no related votes here.
vi.mock('../api/parliament-api-sync', () => ({
  getParliamentVoteSummary: () => undefined,
}))

import { BillDetailsTab } from './bill-details-tab'

const ai: ParliamentAiBillMetadata = {
  summary: 'Rezumat AI al proiectului.',
  domains: ['Finanțe'],
  keywords: ['buget'],
  valueClass: 'standard',
  model: 'glm-5.2',
  generatedAt: '2026-05-22T09:00:00+03:00',
  trustClass: 'ai_generated',
  privacyClass: 'public',
}

function buildBill(overrides: Partial<ParliamentBillDetail>): ParliamentBillDetail {
  return ParliamentBillDetailSchema.parse({
    billId: '12760',
    number: 'PL-x 237/2012',
    title: 'Proiect de Lege X',
    billType: 'guvern',
    originatingChamber: 'camera',
    currentLocation: 'promulgat',
    currentStageLabel: 'Promulgat',
    lastUpdatedAt: '2023-12-29T00:00:00+03:00',
    legislatureId: '2012',
    longTitle: 'Proiect de Lege X (titlu lung)',
    initiator: { type: 'guvern', departmentName: 'Guvernul României' },
    documents: [],
    timeline: [],
    relatedVotes: [],
    ...overrides,
  })
}

describe('BillDetailsTab AI summary gate (C1)', () => {
  it('shows the AI summary card for a standard bill', () => {
    render(<BillDetailsTab bill={buildBill({ aiMetadata: ai, valueClass: 'standard' })} />)
    expect(screen.getByText('Rezumat generat de AI')).toBeInTheDocument()
    expect(screen.getByText(/^Rezumat generat automat de un model AI\./)).toBeInTheDocument()
  })

  it('hides the AI summary card for a low_value bill', () => {
    render(
      <BillDetailsTab
        bill={buildBill({
          aiMetadata: { ...ai, valueClass: 'low_value' },
          valueClass: 'low_value',
        })}
      />,
    )
    expect(screen.queryByText('Rezumat generat de AI')).not.toBeInTheDocument()
  })

  it('hides the AI summary card when the bill has no aiMetadata', () => {
    render(<BillDetailsTab bill={buildBill({})} />)
    expect(screen.queryByText('Rezumat generat de AI')).not.toBeInTheDocument()
  })
})

describe('BillDetailsTab — where the bill is', () => {
  it('prints no location of our own guess, and keeps the kind and the days', () => {
    render(<BillDetailsTab bill={buildBill({ currentLocation: 'senat', currentStageLabel: 'La comisii' })} />)
    expect(screen.queryByText('Localizare')).not.toBeInTheDocument()
    expect(screen.queryByText('Senat')).not.toBeInTheDocument()
    expect(screen.getByText('La comisii')).toBeInTheDocument()
    expect(screen.getByText('Proiect al Guvernului')).toBeInTheDocument()
    expect(screen.getByText(/^Actualizat .*2023/u)).toBeInTheDocument()
  })
})

describe('BillDetailsTab — no long-title restatement', () => {
  it('does not print the long title, which the hero already carries', () => {
    // `mapBillDetail` sets `longTitle: raw.title ?? title` — the same field the
    // hero prints directly above this tab — so the old "Titlu lung" section
    // repeated the page heading word for word on every bill.
    render(
      <BillDetailsTab bill={buildBill({ longTitle: 'Proiect de Lege X (titlu lung)' })} />,
    )
    expect(screen.queryByText('Titlu lung')).not.toBeInTheDocument()
    expect(
      screen.queryByText('Proiect de Lege X (titlu lung)'),
    ).not.toBeInTheDocument()
  })

  it('keeps the law-milestone line, which the long title never carried', () => {
    render(
      // The milestone itself, not the mapper's Romanian copy in `summary`: the line is worded from it.
      <BillDetailsTab bill={buildBill({ lawMilestone: { lawNumber: '12', lawYear: 2023 } })} />,
    )
    expect(screen.getByText('Devenit Legea nr. 12/2023.')).toBeInTheDocument()
    // No page of this law on the site: plain text.
    expect(screen.queryByRole('link', { name: 'Legea nr. 12/2023' })).toBeNull()
  })

  it('links the law a bill became to its page, inside the sentence', () => {
    render(<BillDetailsTab bill={buildBill({ lawMilestone: { lawNumber: '12', lawYear: 2023, actId: '145905' } })} />)
    const link = screen.getByRole('link', { name: 'Legea nr. 12/2023' })
    expect(link).toHaveAttribute('href', expect.stringContaining('/legislation/acts/145905'))
    expect(link.closest('p')).toHaveTextContent('Devenit Legea nr. 12/2023.')
  })
})

describe('BillDetailsTab — Inițiator', () => {
  const members = ['Unu Ana', 'Doi Ion', 'Trei Eva'].map((memberName, i) => ({ memberId: `2:2024:${i}`, memberName }))
  const card = () => screen.getByRole('heading', { name: 'Inițiator' }).closest('section')!

  it.each([
    [2, '2 parlamentariUnu Ana, Doi Ion'],
    [3, '3 parlamentariUnu Ana, Doi Ion, Trei Eva'],
    [4, '4 parlamentariUnu Ana, Doi Ion, Trei Eva și încă unul'],
    [19, '19 parlamentariUnu Ana, Doi Ion, Trei Eva și încă 16'],
    [20, '20 de parlamentariUnu Ana, Doi Ion, Trei Eva și încă 17'],
    [23, '23 de parlamentariUnu Ana, Doi Ion, Trei Eva și încă 20'],
    [101, '101 parlamentariUnu Ana, Doi Ion, Trei Eva și încă 98'],
    [119, '119 parlamentariUnu Ana, Doi Ion, Trei Eva și încă 116'],
    [120, '120 de parlamentariUnu Ana, Doi Ion, Trei Eva și încă 117'],
  ])('says how many members initiated the bill and names the first three (%i)', (memberCount, text) => {
    render(<BillDetailsTab bill={buildBill({ initiator: { type: 'parlamentar', memberCount, members: members.slice(0, memberCount) } })} />)
    expect(card()).toHaveTextContent(`Inițiator${text}`)
    expect(within(card()).getByRole('link', { name: 'Doi Ion' })).toHaveAttribute('href', '/parlament/membri/2:2024:1?lang=en')
    expect(card()).not.toHaveTextContent('Guvernul')
  })

  it('keeps the card with the name for a bill of one member', () => {
    render(<BillDetailsTab bill={buildBill({ initiator: { type: 'parlamentar', memberCount: 1, members: members.slice(0, 1) } })} />)
    expect(within(card()).getByRole('link', { name: /Unu Ana/ })).toHaveTextContent('Inițiator parlamentar')
    expect(card()).not.toHaveTextContent('1 parlamentar')
  })
})

describe('BillDetailsTab — Versiunea curentă a proiectului', () => {
  const report = { documentId: 'd-1', label: 'Raport comisie', url: 'https://www.cdep.ro/rp234.doc' }

  it('shows the bill’s own text and names no chamber beside it', () => {
    render(<BillDetailsTab bill={buildBill({ documents: [report], currentText: { label: 'Forma adoptată de Senat', url: 'https://www.senat.ro/06L998FS.PDF' } })} />)
    const box = screen.getByRole('heading', { name: 'Versiunea curentă a proiectului' }).closest('section')!
    expect(within(box).getByText('Forma adoptată de Senat')).toBeInTheDocument()
    expect(within(box).getByRole('link', { name: 'Descarcă document' })).toHaveAttribute('href', 'https://www.senat.ro/06L998FS.PDF')
    // The bill began in the Chamber; this text is the Senate's.
    expect(box).not.toHaveTextContent('Camera Deputaților')
  })

  it('shows no box, rather than a report, when our data does not hold the text', () => {
    render(<BillDetailsTab bill={buildBill({ documents: [report] })} />)
    expect(screen.queryByRole('heading', { name: 'Versiunea curentă a proiectului' })).toBeNull()
    expect(screen.queryByText('Raport comisie')).toBeNull()
  })
})

describe('BillDetailsTab — Stadiu curent', () => {
  it('routes from the stage the bill is at to the etape tab that explains it', () => {
    // The card states one fact about where the bill stands. Without a route out
    // of it, reaching the procedure means guessing that "Etape" is the tab that
    // expands what was just read.
    render(<BillDetailsTab bill={buildBill({})} />)
    expect(
      screen.getByRole('link', { name: /Vezi toate etapele parcursului/ }),
    ).toHaveAttribute('href', '/parlament/proiecte/12760/etape?lang=en')
  })
})
