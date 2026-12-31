import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Answer, PopulationCounts } from '../../hooks/use-procurement-analytics'
import { carriedOnSwitch, drillTakes, populationQuestion, queryOf, searchOf, unreadParams, withPopulation } from '../../lib/analytics-model'
import { PopulationNav } from './analytics-head'
import { QUESTIONS, questionServed, type Question } from '../../lib/analytics-questions'
import { readoutNotes } from './analytics-view'

/**
 * PROC-002 and PROC-003: the filters the API refuses for a population are neither offered nor sent. An address that carries
 * one drops it and says why; another population's count that would drop one is a dash, never a wider question's number.
 */

const EMPTY = { period: null, figures: { data: null }, concentration: { data: null }, ranking: { data: null }, series: { data: null }, years: { data: null } } as unknown as Answer
const NAMER = { names: { orgs: new Map(), cpv: new Map(), daSuppliers: new Map(), caSuppliers: new Map() }, divisions: new Map(), counties: new Map([['SB', 'Sibiu']]), localities: null } as never

describe('an address carrying a refused filter', () => {
  it('says it could not use it, and why', () => {
    const search = { tip: 'contracte', judet: 'SB', titlu: 'laptop' } as never
    const notes = readoutNotes(queryOf(search), EMPTY, search)
    expect(notes.unread).toContain('judet=SB')
    expect(notes.unread).toContain('titlu=laptop')
    expect(notes.unread).toContain('Pentru contracte nu se pot alege încă locul instituției, procedura, cuvintele din titlu și valoarea')
  })

  it.each(['directe', 'contracte', 'acorduri'] as const)('omits rejected party values for %s', (tip) => {
    const search = { tip, furnizor: '1234567890123' }
    const warning = readoutNotes(queryOf(search), EMPTY, search).unread
    expect(warning).toContain('furnizor')
    expect(warning).not.toContain(search.furnizor)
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

describe('a move to another population (Sol review, PROC-003)', () => {
  it('keeps in the address the filters the new population cannot take, so the page says them, and a move back reads them', () => {
    const direct = { judet: 'SB', valoare: '1000..', cpv: '45' }
    const toContracts = withPopulation(queryOf(direct), 'contracte')
    // The category goes in the query's own words; the county and the value range stay as the address had them.
    expect(carriedOnSwitch(direct, toContracts)).toEqual({ judet: 'SB', valoare: '1000..' })
    const arrived = { ...carriedOnSwitch(direct, toContracts), tip: 'contracte', cpv: '45' }
    expect(unreadParams(arrived).map((item) => item.param)).toEqual(['judet', 'valoare'])
    expect(readoutNotes(queryOf(arrived), EMPTY, arrived).unread).toContain('Pentru contracte nu se pot alege încă locul instituției')
    // Back on the direct purchases: the county and the value range are read again.
    const back = withPopulation(queryOf(arrived), 'directe')
    const returned = { ...carriedOnSwitch(arrived, back), cpv: '45' }
    expect(queryOf(returned).filters.loc).toEqual({ level: 'judet', values: ['SB'] })
    expect(queryOf(returned).valoare).toEqual({ min: 1000, max: null })
  })

  it('carries nothing on a move within the population', () => {
    const search = { tip: 'contracte', judet: 'SB' }
    expect(carriedOnSwitch(search, queryOf(search))).toEqual({})
  })
})

describe('a drill the population cannot take (Sol review, PROC-003)', () => {
  it('opens no drill on a contract grouping by the buyer’s place or the procedure, and keeps the others', () => {
    const contracts = queryOf({ tip: 'contracte' })
    expect(drillTakes(contracts, { axis: 'loc', level: 'judet' })).toBe(false)
    expect(drillTakes(contracts, { axis: 'procedura', level: 'tip' })).toBe(false)
    expect(drillTakes(contracts, { axis: 'cumparator', level: 'cui' })).toBe(true)
    expect(drillTakes(contracts, { axis: 'timp', bucket: 'year' })).toBe(true)
    expect(drillTakes(queryOf({}), { axis: 'loc', level: 'judet' })).toBe(true)
  })

  it('says a grouping by the firm’s place, which no population takes, and not one that gives way to the filters’ next question', () => {
    expect(unreadParams({ tip: 'contracte', dupa: 'judet_firma' }).map((item) => item.param)).toEqual(['dupa'])
    expect(unreadParams({ cumparator: '4305857', dupa: 'institutie' })).toEqual([])
  })
})

describe('a tab’s count (Sol review, PROC-003)', () => {
  it('counts the question a click lands on: a county carried unread on the contracts is the direct purchases’ again', () => {
    const contracts = { tip: 'contracte', judet: 'SB' }
    const direct = populationQuestion(contracts, 'directe')
    expect(direct.drops).toBe(false)
    expect(direct.query.filters.loc).toEqual({ level: 'judet', values: ['SB'] })
    // The frameworks cannot take it either: a dash.
    expect(populationQuestion(contracts, 'acorduri').drops).toBe(true)
    // The tab the reader is on counts its own question.
    expect(populationQuestion(contracts, 'contracte').drops).toBe(false)
  })

  it('is a dash where the address’s title words would go unused', () => {
    expect(populationQuestion({ tip: 'contracte', titlu: 'laptop' }, 'directe').drops).toBe(true)
    expect(populationQuestion({ cpv: '45' }, 'contracte').drops).toBe(false)
  })
})

describe('round 2 (Sol review, PROC-003)', () => {
  it('reads no reversed value range, on any tab: the API refuses one', () => {
    expect(queryOf({ valoare: '2000..1000' }).valoare).toBeNull()
    expect(unreadParams({ valoare: '2000..1000' }).map((item) => item.param)).toEqual(['valoare'])
    expect(populationQuestion({ tip: 'contracte', valoare: '2000..1000' }, 'directe')).toMatchObject({ drops: true, query: { valoare: null } })
  })

  it('never carries a party’s code the address could not read', () => {
    const search = { furnizor: '1234567890123', judet: 'SB' }
    expect(carriedOnSwitch(search, withPopulation(queryOf(search), 'contracte'))).toEqual({ judet: 'SB' })
  })

  it('offers no ready question about a filter its population cannot take', () => {
    expect(QUESTIONS.find((item) => item.id === 'negociere')).toSatisfy((item: Question) => !questionServed(item))
    expect(QUESTIONS.filter((item) => questionServed(item)).length).toBeGreaterThan(5)
  })

  it('offers no ready question the page would answer by another grouping', () => {
    // Where the firms are is served by no source: the page would list the county's institutions instead.
    expect(QUESTIONS.find((item) => item.id === 'local')).toSatisfy((item: Question) => !questionServed(item))
    const offered = QUESTIONS.filter((item) => questionServed(item)).map((item) => JSON.stringify(searchOf(item.query)))
    expect(new Set(offered).size).toBe(offered.length)
  })
})
