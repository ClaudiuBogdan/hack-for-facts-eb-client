import { describe, expect, it, vi } from 'vitest'
import type { InstitutionYear, Pair } from './contract-award-context'
import { categoryPlaceText, changeText, kindMeaning, onlyContractText, pairText, partText, placeText, yearSpan } from './contract-award-context-text'

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const mark = (id: number, amount: number | null) => ({ id: `r${id}`, day: '2025-05-14', amount, title: null })
const year = (over: Partial<InstitutionYear>): InstitutionYear => ({ year: 2025, total: 46, marks: [], rank: 5, ...over })
const about = { kind: 'ordinary', rankable: true, span: '2025' }

describe('the sentences around a contract award', () => {
  it('says the place in the institution’s year, by the kind of record, and none for one that may not be ranked', () => {
    expect(placeText(year({}), about)).toBe('Al cincilea ca valoare din 46 de contracte atribuite de instituție în 2025.')
    expect(placeText(year({ total: 1, rank: 1 }), { ...about, kind: 'framework_agreement' })).toBe('Singurul acord-cadru semnat de instituție în 2025.')
    expect(placeText(year({ rank: null, total: 1260 }), about)).toBe('Nu e între cele mai mari contracte atribuite de instituție în 2025.')
    expect(placeText(year({}), { ...about, rankable: false })).toBeNull()
  })

  it('says what the chart holds when it is not the whole year, and why', () => {
    const full = Array.from({ length: 50 }, (_, index) => mark(index, 10))
    expect(partText(year({ total: 1260, marks: full }), 'ordinary')).toBe('Desenul arată cele mai mari 50; instituția are 1.260 de contracte în an.')
    expect(partText(year({ total: 3, marks: [mark(1, 10), mark(2, 5), mark(3, null)] }), 'ordinary')).toBe(
      'Desenul arată 2 din 3 contracte: restul nu au o valoare care să se poată compara.',
    )
    expect(partText(year({ total: 2, marks: [mark(1, 10), mark(2, 5)] }), 'ordinary')).toBeNull()
  })

  it('cuts the year in progress at the award data’s day, and no other', () => {
    expect(yearSpan(2026, '2026-11-28')).toBe('2026, până pe 28 noiembrie')
    expect(yearSpan(2025, '2026-11-28')).toBe('2025')
  })

  it('ends a sentence about the year in progress with one full stop, in every month', () => {
    const inYear = year({ total: 34, rank: 2 })
    const place = { name: { ro: 'Servere', en: 'Servers' }, total: 35, rank: null, wider: true }
    for (let month = 1; month <= 12; month++) {
      const span = yearSpan(2026, `2026-${String(month).padStart(2, '0')}-28`)
      for (const text of [placeText(inYear, { kind: 'ordinary', rankable: true, span }), categoryPlaceText(place, 'ordinary', span)]) expect(text).not.toContain('..')
    }
  })

  it('says what the two did, and a lone framework agreement as one', () => {
    const pair: Pair = { years: [], contracts: 3, frameworks: 1, direct: 2, directLei: 1500 }
    expect(pairText(pair, 2018)).toMatch(/^Din 2018 încoace: 3 contracte, (un|1) acord-cadru, 2 achiziții directe \(/u)
    expect(onlyContractText(['Alfa SRL', 'Beta SRL'], 2018, 'ordinary')).toBe('Cu Alfa SRL și Beta SRL, e singurul contract din 2018 încoace.')
    expect(onlyContractText(['Alfa SRL'], 2018, 'framework_agreement')).toContain('e singurul acord-cadru din 2018 încoace')
  })

  it('compares with the country only past a handful, and explains only the kinds that need it', () => {
    const place = { name: { ro: 'Servere', en: 'Servers' }, total: 35, rank: 3, wider: false }
    expect(categoryPlaceText(place, 'call_off', '2025')).toBe('În toată țara: al treilea ca valoare din 35 de contracte pentru „servere” în 2025.')
    expect(categoryPlaceText({ ...place, total: 4 }, 'ordinary', '2025')).toBeNull()
    expect(kindMeaning('ordinary')).toBeNull()
    expect(kindMeaning('framework_agreement')).toContain('cel mult până la valoarea maximă a acordului')
  })

  it('says that the category compared is a wider one than the contract’s own, only when it is', () => {
    const place = { name: { ro: 'Lucrări de construcții de drumuri', en: null }, total: 2840, rank: 1, wider: true }
    expect(categoryPlaceText(place, 'ordinary', '2025')).toBe(
      'În toată țara: primul ca valoare din 2.840 de contracte din categoria mai largă „lucrări de construcții de drumuri”, în 2025.',
    )
    expect(categoryPlaceText({ ...place, rank: null }, 'ordinary', '2025')).toBe(
      'În toată țara: 2.840 de contracte din categoria mai largă „lucrări de construcții de drumuri”, în 2025. Acesta nu e între primele 50 ca valoare.',
    )
  })

  it('says a change of zero as no change', () => {
    expect(changeText({ changeLei: 0, changeDay: null })).toBe('Contractul a fost modificat, fără schimbare de preț.')
    expect(changeText({ changeLei: null, changeDay: '2026-01-01' })).toBeNull()
  })
})
