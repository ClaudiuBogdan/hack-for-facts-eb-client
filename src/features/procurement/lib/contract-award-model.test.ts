import { describe, expect, it, vi } from 'vitest'
import {
  caBuyerShown,
  caPartyLabel,
  caRecordNotes,
  caWindowOf,
  floorCut,
  caWinnerShown,
  isContractAwardId,
  caWinnerLinkOf,
  countryName,
  mapBuyerContractAwards,
  mapContractAward,
} from './contract-award-model'
import { caAmountText, caTotalText, lotEstimateText } from './contract-award-text'
import { rawAward, rawAwards, rawRow, RECORD_ID } from './contract-award.fixture'

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/**
 * Contract awards from procurement v3 (PROC-KB0Z step 1): a winner is said as
 * the API serves it and links only as a named company (PROC-KR9T), a buyer
 * links only as an authority, and the published window starts in 2021.
 */
describe('contract-award parties', () => {
  it('links a gated company to the supplier’s page, a registry-named company outside the gate to its awards, and no one else', () => {
    const company = caWinnerShown({ displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL' })
    expect(caWinnerLinkOf(company, true)).toEqual({ to: 'supplier', code: '14837428' })
    expect(caPartyLabel(company)).toBe('CONSTRUCT TEST SRL')
    // Outside the direct purchases' gate, named from the register (KB0Z): the supplier's page has nothing for it.
    expect(caWinnerLinkOf(company, false)).toEqual({ to: 'winner', code: '14837428' })
    // A code the by-winner list does not take (a leading zero, too long): plain text, never a list that must refuse it.
    expect(caWinnerLinkOf(caWinnerShown({ displayKind: 'company', fiscalCode: '01483742', name: 'FIRMA SRL' }), false)).toBeNull()
    expect(caWinnerLinkOf(caWinnerShown({ displayKind: 'company', fiscalCode: '12345678901', name: 'FIRMA SRL' }), false)).toBeNull()
    // `disclosed` absent: no link either way.
    expect(caWinnerLinkOf(company, null)).toBeNull()
    // A company the API serves with no name: its code, said as missing from the registry, and no link.
    const unnamed = caWinnerShown({ displayKind: 'company', fiscalCode: '4305857', name: '  ' })
    expect(caWinnerLinkOf(unnamed, true)).toBeNull()
    expect(caWinnerLinkOf(unnamed, false)).toBeNull()
    expect(caPartyLabel(unnamed)).toBe('CUI 4305857 (denumire indisponibilă în registrul firmelor)')
    // A named company with no code: no page to link to.
    expect(caWinnerLinkOf(caWinnerShown({ displayKind: 'company', fiscalCode: null, name: 'FIRMA SRL' }), true)).toBeNull()
  })

  it('says a masked person, a code alone, a withheld and an unidentified winner as plain text, and an unknown kind as nothing', () => {
    const masked = caWinnerShown({ displayKind: 'person_masked', fiscalCode: '30111222', name: 'Ion P*** PFA' })
    expect(caWinnerLinkOf(masked, true)).toBeNull()
    expect(caWinnerLinkOf(masked, false)).toBeNull()
    expect(caPartyLabel(masked)).toBe('Ion P*** PFA (CUI 30111222)')
    expect(caPartyLabel(caWinnerShown({ displayKind: 'person_masked', fiscalCode: '30111222', name: null }))).toBe('CUI 30111222 (nume nepublicat)')
    const code = caWinnerShown({ displayKind: 'code_only', fiscalCode: '30111223', name: null })
    expect(caWinnerLinkOf(code, false)).toBeNull()
    expect(caPartyLabel(code)).toBe('CUI 30111223 (nume nepublicat)')
    // A code or a name under a withheld kind, or one the client does not know, is never shown.
    expect(caPartyLabel(caWinnerShown({ displayKind: 'withheld', fiscalCode: '1850101123456', name: 'Ion Popescu' }))).toBe('Câștigător nepublicat')
    expect(caPartyLabel(caWinnerShown({ displayKind: 'natural_person', fiscalCode: '1850101123456', name: 'Ion Popescu' }))).toBe('Câștigător nepublicat')
    expect(caPartyLabel(caWinnerShown({ displayKind: 'unidentified', fiscalCode: null, name: null }))).toBe('Câștigător fără CUI românesc valid')
  })

  it('calls an unidentified winner a partner only where the API says it is one', () => {
    const label = (winner: Partial<Parameters<typeof caWinnerShown>[0]>) => caPartyLabel(caWinnerShown({ displayKind: 'unidentified', fiscalCode: null, name: null, ...winner }))
    expect(label({ groupPartner: true })).toBe('Alt partener')
    for (const groupPartner of [false, null, undefined]) expect(label({ groupPartner })).toBe('Câștigător fără CUI românesc valid')
    // A partner the API names, by its name or its code, or withholds, is said as any other winner.
    expect(label({ displayKind: 'company', fiscalCode: '14837428', name: 'BETA TEST SRL', groupPartner: true })).toBe('BETA TEST SRL')
    expect(label({ displayKind: 'code_only', fiscalCode: '30111223', groupPartner: true })).toBe('CUI 30111223 (nume nepublicat)')
    expect(label({ displayKind: 'withheld', groupPartner: true })).toBe('Câștigător nepublicat')
  })

  it('never keeps a 13-digit code, whatever kind serves it: it is no code at all', () => {
    // A code that cannot be a person's (month 99), standing in for one.
    const person = '1809901221140'
    expect(caWinnerShown({ displayKind: 'person_masked', fiscalCode: person, name: 'Ion P*** PFA' })).toEqual({ kind: 'masked', name: 'Ion P*** PFA', code: null })
    expect(caWinnerShown({ displayKind: 'person_masked', fiscalCode: person, name: null })).toEqual({ kind: 'withheld' })
    expect(caWinnerShown({ displayKind: 'code_only', fiscalCode: person, name: null })).toEqual({ kind: 'withheld' })
    expect(caWinnerShown({ displayKind: 'company', fiscalCode: person, name: null })).toEqual({ kind: 'unidentified' })
    expect(caWinnerShown({ displayKind: 'company', fiscalCode: ` RO${person} `, name: 'FIRMA SRL' })).toEqual({ kind: 'company', name: 'FIRMA SRL', code: null })
    expect(caBuyerShown({ displayKind: 'authority', fiscalCode: person, name: 'PRIMĂRIA' })).toEqual({ kind: 'company', name: 'PRIMĂRIA', code: null, authority: false })
    expect(caBuyerShown({ displayKind: 'person_masked', fiscalCode: person, name: 'Maria I***' })).toEqual({ kind: 'masked', name: 'Maria I***', code: null, authority: false })
    expect(caBuyerShown({ displayKind: 'unknown', fiscalCode: person, name: null })).toEqual({ kind: 'withheld', authority: false })
    for (const shown of [caWinnerShown({ displayKind: 'person_masked', fiscalCode: person, name: 'Ion P*** PFA' }), caBuyerShown({ displayKind: 'authority', fiscalCode: person, name: null })]) {
      expect(caPartyLabel(shown)).not.toContain(person)
    }
  })

  it('marks a buyer’s name taken from SEAP, never one with no name or a person’s (owner, 25 December 2026)', () => {
    const buyer = { displayKind: 'authority', fiscalCode: '24822890', name: 'ASOCIATIA ECONEAMT' }
    expect(caBuyerShown({ ...buyer, nameSource: 'portal' })).toMatchObject({ name: 'ASOCIATIA ECONEAMT', fromSeap: true })
    expect(caBuyerShown({ ...buyer, nameSource: 'registry' })).not.toHaveProperty('fromSeap')
    expect(caBuyerShown({ ...buyer, name: null, nameSource: 'portal' })).not.toHaveProperty('fromSeap')
    expect(caBuyerShown({ displayKind: 'person_masked', fiscalCode: '30111222', name: 'Maria I***', nameSource: 'portal' })).not.toHaveProperty('fromSeap')
  })

  it('links a buyer only as an authority, and says a person or an unknown buyer by what the API gives', () => {
    expect(caBuyerShown({ displayKind: 'authority', fiscalCode: '4364446', name: 'ORAȘUL OTOPENI' })).toMatchObject({ kind: 'company', authority: true })
    expect(caPartyLabel(caBuyerShown({ displayKind: 'authority', fiscalCode: '4364446', name: null }), 'buyer')).toBe('CUI 4364446')
    const person = caBuyerShown({ displayKind: 'person_masked', fiscalCode: '30111222', name: 'Maria I***' })
    expect(person.authority).toBe(false)
    expect(caPartyLabel(person, 'buyer')).toBe('Maria I*** (CUI 30111222)')
    const unknown = caBuyerShown({ displayKind: 'unknown', fiscalCode: '30111224', name: 'should not show' })
    expect(unknown.authority).toBe(false)
    expect(caPartyLabel(unknown, 'buyer')).toBe('CUI 30111224 (nume nepublicat)')
  })
})

describe('contract-award ids and the published window', () => {
  it('takes an award id as the API parses it, and nothing else', () => {
    expect(isContractAwardId(RECORD_ID)).toBe(true)
    expect(isContractAwardId('123456')).toBe(false)
    expect(isContractAwardId('e_licitatie:da:1:2')).toBe(false)
    expect(isContractAwardId('e_licitatie:ca:1:2:3')).toBe(false)
    expect(isContractAwardId('E:ca:1:2')).toBe(false)
  })

  it('asks a period as it is, and tells from the floor an answer names whether it lies before it or is cut by it', () => {
    // No floor of the client's own: the API raises the start to its floor, the totals included (`caAwardDayFrom`).
    expect(caWindowOf({ from: '2020-01', through: null, year: 2020 })).toEqual({ from: '2020-01-01', to: '2020-12-31' })
    expect(caWindowOf({ from: '2025-06', through: '2026-05', year: 2026 })).toEqual({ from: '2025-06-01', to: '2026-05-31' })
    for (const [floor, cuts] of [
      ['2021-01-01', ['before', 'clipped', 'whole']],
      // A floor moved back to 2018: 2020 is published, and 2019–2020 is whole.
      ['2018-01-01', ['whole', 'whole', 'whole']],
    ] as const) {
      expect([
        floorCut({ from: '2020-01-01', to: '2020-12-31' }, floor),
        floorCut({ from: '2020-06-01', to: '2021-05-31' }, floor),
        floorCut({ from: '2024-01-01', to: '2024-12-31' }, floor),
      ]).toEqual(cuts)
    }
  })
})

describe('contract-award records', () => {
  it('maps the counts and a page, winners in their order, amounts as numbers', () => {
    const mapped = mapBuyerContractAwards(
      rawAwards({
        rows: [
          rawRow({
            winnerCount: 2,
            flags: ['joint_win'],
            winners: [
              { order: 2, displayKind: 'code_only', fiscalCode: '30111223', name: null, disclosed: false },
              { order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: true },
            ],
          }),
        ],
      }),
    )
    expect(mapped).toMatchObject({ recordCount: 3, valuedCount: 2, identityReviewCount: 1, undatedCount: 0, total: 1, floor: '2021-01-01' })
    expect(mapped.rows[0]?.amountLei).toBe(1250000.5)
    expect(mapped.rows[0]?.winners.map((winner) => winner.order)).toEqual([1, 2])
  })

  it('keeps a framework ceiling and a record under review apart from an award, and shows only a portal address as the source', () => {
    const ceiling = mapContractAward(rawAward({ record: { valueKind: 'framework_ceiling', contractKind: 'framework_agreement', status: 'identity_review', additive: false } }).award)
    expect(ceiling.ceiling).toBe(true)
    expect(ceiling).toMatchObject({ underReview: true, amountReview: false, counted: false })
    expect(caRecordNotes(ceiling)[0]).toContain('nu intră în niciun total')
    expect(mapContractAward(rawAward().award).sourceUrl).toBe('https://www.e-licitatie.ro/pub/notices/contract-award-notices/view/100234')
    expect(mapContractAward(rawAward({ record: { sourceUrl: 'https://example.com/e-licitatie.ro' } }).award).sourceUrl).toBeNull()
    expect(mapContractAward(rawAward({ record: { sourceUrl: 'http://www.e-licitatie.ro/x' } }).award).sourceUrl).toBeNull()
  })

  it('says an amount being checked is the amount, with the reason flagged, never the contract', () => {
    const read = (flags: readonly string[]) => mapContractAward(rawAward({ record: { status: 'amount_review', additive: false, flags: [...flags] } }).award)
    const estimate = read(['amount_against_estimate'])
    expect(estimate).toMatchObject({ underReview: true, amountReview: true, counted: false })
    expect(estimate.amountLei).not.toBeNull()
    expect(caRecordNotes(estimate)).toEqual(['Suma e în verificare: nu se potrivește cu estimarea din același anunț. O arătăm așa cum apare în SEAP, dar nu o adunăm la totaluri.'])
    expect(caRecordNotes(read(['repeated_ceiling']))).toEqual(['Suma e în verificare: același plafon pare adunat o dată pentru fiecare lot. O arătăm așa cum apare în SEAP, dar nu o adunăm la totaluri.'])
    expect(caRecordNotes(read([]))).toEqual(['Suma e în verificare. O arătăm așa cum apare în SEAP, dar nu o adunăm la totaluri.'])
  })

  it('does not call a framework under review when it only has no published amount', () => {
    const ceiling = mapContractAward(rawAward({ record: { valueKind: 'framework_ceiling', contractKind: 'framework_agreement', status: 'awarded', additive: false, amountLei: null, nativeAmount: null, flags: [] } }).award)
    expect(ceiling).toMatchObject({ underReview: false, counted: false, amountLei: null })
    expect(caRecordNotes(ceiling)).toEqual([])
  })

  it('opens the notice’s /pub/ page for an api-pub read, and names SEAP without a link when it has none (owner, 5 Dec 2026)', () => {
    expect(mapContractAward(rawAward({ record: { sourceUrl: 'https://e-licitatie.ro/api-pub/C_PUBLIC_CANotice/get/100245309' } }).award).sourceUrl).toBe(
      'https://e-licitatie.ro/pub/notices/ca-notices/view-c/100245309',
    )
    expect(mapContractAward(rawAward({ record: { sourceUrl: 'https://e-licitatie.ro/api-pub/NoticeCommon/GetCANoticeList/' } }).award).sourceUrl).toBeNull()
  })

  it('says winners unnamed when the API could not read the names view, which is no error', () => {
    expect(mapBuyerContractAwards(rawAwards()).winnersUnnamed).toBe(false)
    expect(mapBuyerContractAwards(rawAwards({ records: { disclosureKey: 'unavailable' } })).winnersUnnamed).toBe(true)
    const raw = rawAward()
    expect(mapContractAward({ ...raw.award, disclosureKey: 'unavailable' }).winnersUnnamed).toBe(true)
  })

  it('cancels a lot only when the source says cancelled', () => {
    const lot = (cancelledStatus: string | null) => mapContractAward(rawAward({ lots: [{ lotOrder: 1, lotNumber: '1', title: 'Lot', cpvCode: null, estimatedValue: null, currency: null, isEuFunded: null, cancelledStatus }] }).award).lots[0]?.cancelled
    expect(['cancelled', 'not_cancelled', 'unknown', 'not_expected', null].map(lot)).toEqual([true, false, false, false, false])
  })

  it('says an amount with no lei as served, and a lot with no currency as such, never as lei or as no value', () => {
    expect(caAmountText({ amountLei: null, nativeAmount: 100, currency: 'EUR', otherCurrency: false }, true)).toBe('100,00\u00a0EUR, fără echivalent în lei')
    expect(caAmountText({ amountLei: null, nativeAmount: null, currency: null, otherCurrency: false }, true)).toBe('fără valoare publicată')
    expect(lotEstimateText({ estimatedValue: 1500, currency: null, otherCurrency: false })).toBe('estimat 1.500,00, monedă nepublicată')
    expect(lotEstimateText({ estimatedValue: 1500, currency: 'RON', otherCurrency: false })).toBe('estimat 1.500\u00a0lei')
  })

  it('keeps the portal’s own code of a currency off the page: the lei alone, and what is known of the estimate', () => {
    const lot = { ...rawAward().award.lots[0]!, estimatedValue: '20386676.80', currency: 'portal:2' }
    const award = mapContractAward(rawAward({ record: { nativeAmount: '3438414.76', currency: 'portal:2', flags: ['foreign_equivalent'] }, lots: [lot] }).award)
    expect(award.currency).toBeNull()
    expect(caAmountText(award, true)).toBe('1.250.000,50\u00a0lei')
    expect(caRecordNotes(award)).toEqual(['Valoarea în lei e echivalată din altă monedă.'])
    expect(lotEstimateText(award.lots[0]!)).toBe('estimat 20.386.676,80, în altă monedă')
    const noLei = (currency: string | null) => caAmountText(mapContractAward(rawAward({ record: { amountLei: null, nativeAmount: '1000', currency } }).award), true)
    expect([noLei('portal:2'), noLei('portal:0'), noLei(null)]).toEqual(['1.000,00, în altă monedă', '1.000,00, monedă nepublicată', '1.000,00, monedă nepublicată'])
    expect(mapContractAward(rawAward({ lots: [{ ...lot, currency: 'EUR' }] }).award).lots[0]).toMatchObject({ currency: 'EUR', otherCurrency: false })
    expect(mapContractAward(rawAward({ lots: [{ ...lot, currency: null }] }).award).lots[0]).toMatchObject({ currency: null, otherCurrency: false })
  })

  it('says a joint win, a converted currency and a zero value, and nothing for a provenance flag', () => {
    expect(caRecordNotes({ flags: ['list_value'], underReview: false, amountReview: false, currency: 'RON', winnerCount: 1 })).toEqual([])
    const notes = caRecordNotes({ flags: ['joint_win', 'foreign_equivalent', 'zero'], underReview: false, amountReview: false, currency: 'EUR', winnerCount: 2 })
    expect(notes).toHaveLength(3)
    expect(notes[1]).toContain('EUR')
  })
})

describe('contract-award money', () => {
  const plain = (text: string) => text.replace(/\u00a0/gu, ' ')

  it('says a sum under a thousand lei exactly, so a nonzero sum is never „0 lei", and a change with its sign', () => {
    expect(plain(caTotalText(0.01, false))).toBe('0,01 lei')
    expect(plain(caTotalText(-0.05, true))).toBe('−0,05 lei')
    expect(plain(caTotalText(0.4, true))).toBe('+0,40 lei')
    expect(plain(caTotalText(0, true))).toBe('0 lei')
    expect(plain(caTotalText(84_512_330.15, false))).toBe('84,5 mil. lei')
    expect(plain(caTotalText(-1_350_000, true))).toBe('−1,4 mil. lei')
  })
})

describe('a foreign winner (PROC-7MDE)', () => {
  it('is said by its published name and its country, with no code and no link', () => {
    const shown = caWinnerShown({ displayKind: 'foreign', fiscalCode: null, name: 'ANKARA YAPI A.S.', country: 'TR' })
    expect(shown).toEqual({ kind: 'foreign', name: 'ANKARA YAPI A.S.', country: 'TR' })
    expect(caPartyLabel(shown)).toBe(`ANKARA YAPI A.S. (Câștigător străin · ${countryName('TR')})`)
    expect(caWinnerLinkOf(shown, null)).toBeNull()
  })

  it('says the country alone without a name, and „Câștigător străin" without a country', () => {
    expect(caPartyLabel(caWinnerShown({ displayKind: 'foreign', fiscalCode: null, name: null, country: 'PL' }))).toBe(`Câștigător străin · ${countryName('PL')}`)
    expect(caPartyLabel(caWinnerShown({ displayKind: 'foreign', fiscalCode: null, name: 'X GMBH', country: null }))).toBe('X GMBH (Câștigător străin)')
    // Before the API serves the field: no country, still a foreign winner.
    expect(caPartyLabel(caWinnerShown({ displayKind: 'foreign', fiscalCode: null, name: null }))).toBe('Câștigător străin')
  })

  it('never says Romania or anything but a two-letter code as a country', () => {
    for (const country of ['RO', 'tr', 'TUR', '', 'T1']) {
      expect(caWinnerShown({ displayKind: 'foreign', fiscalCode: null, name: null, country })).toEqual({ kind: 'foreign', name: null, country: null })
    }
  })

  it('leaves every other winner as it was: a code-less one keeps its own label', () => {
    expect(caPartyLabel(caWinnerShown({ displayKind: 'unidentified', fiscalCode: null, name: null, country: 'TR' }))).toBe('Câștigător fără CUI românesc valid')
  })
})

describe('countryName', () => {
  it('says a country in the page’s language from the pinned table, the same on the server and in the browser', async () => {
    // The test double of Lingui keeps its locale in a plain field (src/test/mocks/lingui-core.ts): set it as the page would.
    const { i18n } = await import('@lingui/core')
    const page = i18n as { locale: string }
    const before = page.locale
    try {
      page.locale = 'ro'
      expect([countryName('TR'), countryName('PL'), countryName('GB')]).toEqual(['Turcia', 'Polonia', 'Regatul Unit'])
      page.locale = 'en'
      expect([countryName('TR'), countryName('PL'), countryName('GB')]).toEqual(['Türkiye', 'Poland', 'United Kingdom'])
      // An unknown code is said as itself.
      expect(countryName('QZ')).toBe('QZ')
    } finally {
      page.locale = before
    }
  })
})
