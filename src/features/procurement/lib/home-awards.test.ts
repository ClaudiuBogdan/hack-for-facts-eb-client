import { describe, expect, it } from 'vitest'
import type { RecordRow } from '../api/procurement-analytics-api'
import { caPartyLabel } from './contract-award-model'
import { awardsToRead, homeAwardsOf, type AwardParties } from './home-awards'

/** A records row as the analytics read maps a contract award (shapes from dev, 1 December 2026). */
function row(overrides: Partial<RecordRow> = {}): RecordRow {
  return {
    id: 'elicitatie_api_pub:ca:100548706:106357678',
    href: '/procurement/contract-awards/elicitatie_api_pub:ca:100548706:106357678',
    title: 'PROIECTAREA ȘI EXECUȚIA AUTOSTRĂZII BRAȘOV',
    authority: { cui: '16054368', name: 'COMPANIA NAŢIONALĂ DE ADMINISTRARE A INFRASTRUCTURII RUTIERE S.A.' },
    supplier: { cui: null, name: null, displayKind: null },
    value: 6_626_404_001,
    date: '2025-05-14',
    ...overrides,
  }
}

const company = (cui: string, name: string): RecordRow['supplier'] => ({ cui, name, displayKind: 'company' })

const joint: AwardParties = {
  winnerCount: 2,
  winners: [
    { displayKind: 'foreign', fiscalCode: null, name: 'MAKYOL Insaat Sanayi Turizm ve Ticaret A.S.', country: 'TR' },
    { displayKind: 'company', fiscalCode: '6891914', name: 'STRABAG SRL', country: null },
  ],
  buyer: { displayKind: 'authority', fiscalCode: '16054368', name: 'COMPANIA NAŢIONALĂ DE ADMINISTRARE A INFRASTRUCTURII RUTIERE S.A.' },
}

const one = (winner: AwardParties['winners'][number]): AwardParties => ({ winnerCount: 1, winners: [winner], buyer: null })

describe('awardsToRead', () => {
  it('asks the award’s own read only for rows the list names no winner on, and whose record the API has', () => {
    const rows = [
      row({ id: 'joint' }),
      row({ id: 'named', supplier: company('16601724', 'Porr Construct SRL') }),
      row({ id: 'code', supplier: { cui: '16601724', name: null, displayKind: 'code_only' } }),
      row({ id: 'pending', href: null, detailsPending: true, title: null, authority: { cui: null, name: null } }),
      row({ id: 'unlinked', href: null }),
      // A value the API withholds is still a row whose winners are said.
      row({ id: 'unvalued', value: null }),
    ]
    expect(awardsToRead({ rows })).toEqual(['joint', 'unvalued'])
  })
})

describe('homeAwardsOf', () => {
  it('says a joint win as an association, every member as the award’s page says it, never re-cased', () => {
    const { rows } = homeAwardsOf({ rows: [row()], abstained: false }, new Map([[row().id, joint]]))
    expect(rows[0]).toMatchObject({
      linked: true,
      detailsPending: false,
      joint: true,
      value: 6_626_404_001,
      winners: [
        { kind: 'foreign', name: 'MAKYOL Insaat Sanayi Turizm ve Ticaret A.S.', country: 'TR' },
        { kind: 'company', name: 'STRABAG SRL', code: '6891914' },
      ],
      buyer: { kind: 'company', name: 'COMPANIA NAŢIONALĂ DE ADMINISTRARE A INFRASTRUCTURII RUTIERE S.A.', code: '16054368' },
    })
  })

  it('names a single winner the list names, as served and alone: never an association', () => {
    const { rows } = homeAwardsOf({ rows: [row({ supplier: company('16601724', 'PORR CONSTRUCT SRL') })], abstained: false }, new Map())
    expect(rows[0]?.joint).toBe(false)
    expect(rows[0]?.winners).toEqual([{ kind: 'company', name: 'PORR CONSTRUCT SRL', code: '16601724' }])
    // A code the list gives with no name is said as a code.
    const coded = homeAwardsOf({ rows: [row({ supplier: { cui: '16601724', name: '16601724', displayKind: 'code_only' } })], abstained: false }, new Map())
    expect(coded.rows[0]?.winners).toEqual([{ kind: 'code', code: '16601724' }])
  })

  it('says a masked winner exactly as the API masks it, with its code', () => {
    const { rows } = homeAwardsOf({ rows: [row({ supplier: { cui: '12345678', name: 'POPESCU I. PFA', displayKind: 'person_masked' } })], abstained: false }, new Map())
    expect(rows[0]?.winners).toEqual([{ kind: 'masked', name: 'POPESCU I. PFA', code: '12345678' }])
    expect(caPartyLabel(rows[0]!.winners![0]!)).toBe('POPESCU I. PFA (CUI 12345678)')
  })

  it('says a single winner the award’s read withholds as withheld, not as an association', () => {
    // Served as a code with no code: nothing to say but that it is not published.
    const withheld = homeAwardsOf({ rows: [row()], abstained: false }, new Map([[row().id, one({ displayKind: 'code_only', fiscalCode: null, name: null, country: null })]]))
    expect(withheld.rows[0]).toMatchObject({ joint: false, winners: [{ kind: 'withheld' }] })
    expect(caPartyLabel(withheld.rows[0]!.winners![0]!)).toBe('Câștigător nepublicat')
    const unidentified = homeAwardsOf({ rows: [row()], abstained: false }, new Map([[row().id, one({ displayKind: 'unidentified', fiscalCode: null, name: null, country: null })]]))
    expect(unidentified.rows[0]).toMatchObject({ joint: false, winners: [{ kind: 'unidentified' }] })
  })

  it('names no winner and no association when the award’s own read did not answer', () => {
    const { rows } = homeAwardsOf({ rows: [row()], abstained: false }, new Map())
    expect(rows[0]).toMatchObject({ winners: null, joint: false, linked: true })
  })

  it('takes the buyer from the award’s read when the list has none, and says one with only a code by its code', () => {
    const { rows } = homeAwardsOf({ rows: [row({ authority: { cui: null, name: null } })], abstained: false }, new Map([[row().id, joint]]))
    expect(rows[0]?.buyer).toMatchObject({ kind: 'company', name: 'COMPANIA NAŢIONALĂ DE ADMINISTRARE A INFRASTRUCTURII RUTIERE S.A.', code: '16054368' })
    const coded = homeAwardsOf({ rows: [row({ authority: { cui: '472771', name: '472771' } })], abstained: false }, new Map())
    expect(coded.rows[0]?.buyer).toEqual({ kind: 'company', name: null, code: '472771' })
    // A code the list cannot name takes the name the award's own read has.
    const named = homeAwardsOf({ rows: [row({ authority: { cui: '16054368', name: '16054368' }, supplier: { cui: null, name: null } as never })], abstained: false }, new Map([[row().id, joint]]))
    expect(named.rows[0]?.buyer).toMatchObject({ kind: 'company', name: 'COMPANIA NAŢIONALĂ DE ADMINISTRARE A INFRASTRUCTURII RUTIERE S.A.', code: '16054368' })
  })

  it('keeps an award whose published record is missing, with nothing but its value and day', () => {
    const { rows } = homeAwardsOf({ rows: [row({ id: 'pending', href: null, detailsPending: true, title: null, authority: { cui: null, name: null } })], abstained: false }, new Map())
    expect(rows).toEqual([{ id: 'pending', linked: false, detailsPending: true, date: '2025-05-14', title: null, buyer: null, winners: null, joint: false, value: 6_626_404_001 }])
  })

  it('keeps the newest rows, without amounts, when the API withholds the value order', () => {
    const out = homeAwardsOf({ rows: [row({ value: null }), row({ id: 'b', value: null, supplier: company('1', 'A SRL') })], valueOrderWithheld: true, abstained: false }, new Map())
    expect(out.newestFirst).toBe(true)
    expect(out.rows.map((award) => [award.id, award.value])).toEqual([
      [row().id, null],
      ['b', null],
    ])
  })

  it('says when the figures abstain: unavailable, not none', () => {
    expect(homeAwardsOf({ rows: [], abstained: true }, new Map())).toEqual({ rows: [], newestFirst: false, unavailable: true })
    expect(homeAwardsOf({ rows: [], abstained: false }, new Map()).unavailable).toBe(false)
  })
})
