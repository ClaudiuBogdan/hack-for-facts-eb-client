import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Answer, PopulationCounts } from '../../hooks/use-procurement-analytics'
import { queryOf } from '../../lib/analytics-model'
import { PopulationNav } from './analytics-head'
import { readoutNotes } from './analytics-view'

/**
 * PROC-002 and PROC-003: the filters the API refuses for a population are neither offered nor sent. An address that carries
 * one drops it and says why; another population's count that would drop one is a dash, never a wider question's number.
 */

const EMPTY = { period: null, figures: { data: null }, concentration: { data: null }, ranking: { data: null }, series: { data: null }, years: { data: null } } as unknown as Answer
const NAMER = { names: { orgs: new Map(), cpv: new Map(), daSuppliers: new Map() }, divisions: new Map(), counties: new Map([['SB', 'Sibiu']]), localities: null } as never

describe('an address carrying a refused filter', () => {
  it('says it could not use it, and why', () => {
    const search = { tip: 'contracte', judet: 'SB', titlu: 'laptop' } as never
    const notes = readoutNotes(queryOf(search), EMPTY, search)
    expect(notes.unread).toContain('judet=SB')
    expect(notes.unread).toContain('titlu=laptop')
    expect(notes.unread).toContain('Pentru contracte nu se pot alege încă locul instituției, procedura, cuvintele din titlu și valoarea')
  })

  it('says why a firm’s place was dropped, on any tab', () => {
    const search = { judet_firma: 'CJ' } as never
    expect(readoutNotes(queryOf(search), EMPTY, search).unread).toContain('Locul firmei nu se poate alege: sursele servite nu îl dau.')
  })

  it('adds no reason for a key dropped for another cause', () => {
    const search = { cumparator: 'abc' } as never
    expect(readoutNotes(queryOf(search), EMPTY, search).unread).not.toMatch(/nu se pot alege încă|Locul firmei/u)
  })
})

describe('another population’s count', () => {
  it('is a dash, with its reason, when that population would drop one of the question’s filters', () => {
    vi.mock('@tanstack/react-router', async (importOriginal) => ({ ...(await importOriginal<typeof import('@tanstack/react-router')>()), Link: ({ children }: { children: unknown }) => children }))
    const counts: PopulationCounts = {
      directe: { value: 1200, period: null, drops: false },
      contracte: { value: null, period: null, drops: true },
      acorduri: { value: null, period: null, drops: true },
    }
    render(<PopulationNav query={queryOf({ judet: 'SB' })} namer={NAMER} counts={counts} onChange={vi.fn()} />)
    const nav = screen.getByRole('navigation', { name: 'Ce înregistrări' })
    const buttons = within(nav).getAllByRole('button')
    expect(buttons[0]!.textContent).toMatch(/1[.,]200/u)
    expect(buttons[1]!.textContent).toContain('—')
    expect(within(buttons[1]!).getByText('Numărul nu se arată: aici nu se pot aplica toate filtrele întrebării.')).toBeInTheDocument()
  })
})
