import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { i18n } from '@lingui/core'
import { describe, expect, it, vi } from 'vitest'
import { admittedQualification } from '../mocks/fixtures/qualification'
import { buildCompanyProfileModel } from './company-profile-model'
import {
  changeNote,
  companySentence,
  countChangeNote,
  debtSentence,
  financialLede,
  flowCount,
  flowLabel,
  institutionName,
  longFormNotice,
  metricStatusLabel,
  moneyFigureLabel,
  moneyLede,
  moneyPeriod,
  nameLength,
  netChangeNote,
  negativeYearText,
  netResultStatusLabel,
  noDirectPurchasesText,
  noPublicMoneyText,
  notAssessedLabel,
  notAssessedNotice,
  otherBasisNotice,
  pnrrBatchesText,
  pnrrCorrectionText,
  qualificationLede,
  recordsOutsideSumText,
  sizeClassLabel,
  statementPublisherLabel,
  statementStateLabel,
  statusNotice,
  statusText,
} from './company-profile-text'
import { companyFigures } from '../components/profile/company-figures'
import { balanceSummary, companyProfile, financialYear } from './company-profile.fixture'
import { notAssessed } from './financial-qualification'
import { MOCK_REGISTRY_ENVELOPE, mockRegistryEvidence, registryStateEvidence } from '../mocks/fixtures/registry'

// The page's language, pinned: the test environment activates English.
vi.mock('@/lib/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils')>()),
  getUserLocale: () => 'ro',
}))

/** Money as the page writes it: the figure, its scale and the unit held together by no-break spaces. */
const lei = (text: string) => text.replace(/ /gu, '\u00a0')

describe('the company in a sentence', () => {
  it('says what, where and what it declared to ANAF, and only what the record has — never a year', () => {
    // ANAF published no CAEN revision for 5610: the sentence names no activity rather than borrow the registry's name.
    expect(companySentence(buildCompanyProfileModel(companyProfile()))).toBe('Societate cu răspundere limitată din Gherla, Cluj.')
    expect(
      companySentence(buildCompanyProfileModel(companyProfile({ fiscal: { ...companyProfile().fiscal, fiscalCaen: { code: '5610', rev: 'rev2' } } }))),
    ).toBe('Societate cu răspundere limitată din Gherla, Cluj. Cod CAEN fiscal ANAF: restaurante.')
    expect(
      companySentence(
        buildCompanyProfileModel(
          companyProfile({ legalForm: null, registrationDate: null, geography: null, address: { display: '', county: null, locality: null }, fiscal: { ...companyProfile().fiscal, fiscalCaen: null } }),
        ),
      ),
    ).toBe('Firmă.')
  })

  it('lowers the activity’s first letter inside the sentence, not an acronym it starts with', () => {
    const withLabel = (label: string) =>
      companySentence(
        buildCompanyProfileModel(
          companyProfile({
            caenActivities: [{ code: '5610', rev: 'rev2', label, source: 'onrc', classState: 'class' }],
            fiscal: { ...companyProfile().fiscal, fiscalCaen: { code: '5610', rev: 'rev2' } },
            registrationDate: null,
          }),
        ),
      )
    expect(withLabel('Restaurante cu PVC')).toBe('Societate cu răspundere limitată din Gherla, Cluj. Cod CAEN fiscal ANAF: restaurante cu PVC.')
    expect(withLabel('TIC pentru restaurante')).toBe('Societate cu răspundere limitată din Gherla, Cluj. Cod CAEN fiscal ANAF: TIC pentru restaurante.')
  })

  it('sizes the heading by the name', () => {
    expect(['66 Jack SRL', 'ABC-CON-Internațional SRL', 'Societatea Națională de Transport Gaze Naturale Transgaz SA'].map(nameLength)).toEqual([
      'short',
      'medium',
      'long',
    ])
  })
})

describe('status', () => {
  const withStatus = (code: string, label: string) => buildCompanyProfileModel(companyProfile({ status: { code, label } }))

  it('says what a status out of business means for the figures, once', () => {
    expect(statusNotice(withStatus('1048', 'funcțiune'))).toBeNull()
    expect(statusNotice(withStatus('1084', 'radiată'))).toBe('Radiată din registrul comerțului: cifrele de mai jos sunt istoria ei.')
    expect(statusNotice(withStatus('1107', 'insolvență'))).toBe('În procedura insolvenței.')
    // The registry's own word, when it says more than the notice.
    expect(statusNotice(withStatus('1139', 'faliment'))).toBe('În procedura insolvenței: faliment.')
    expect(statusNotice(withStatus('1049', 'dizolvare'))).toBe('În dizolvare sau lichidare.')
  })

  it('writes the chip in the page’s words', () => {
    expect(statusText(withStatus('1048', 'funcțiune'))).toBe('În funcțiune')
    expect(statusText(withStatus('1107', 'insolvență'))).toBe('Insolvență')
    // No consensus in the edition: said as such, never „unknown" or a guess.
    expect(statusText(buildCompanyProfileModel(companyProfile({ status: null })))).toBe('Stare neconfirmată în registru')
  })

  it('says several status codes neutrally — some may be annotations — naming the „în funcțiune" one, choosing none', () => {
    const registry = mockRegistryEvidence({ identifier: 'J1', legalForm: 'SRL', recordedDate: null, countyCode: null, statusCodes: ['1048', '1084'] })
    const model = buildCompanyProfileModel(companyProfile({ status: null, registry }))
    expect(statusText(model)).toBe('Mai multe coduri de stare ONRC')
    expect(statusNotice(model)).toBe(
      'Registrul are mai multe coduri de stare pentru firmă, între care „în funcțiune”; unele pot fi mențiuni, nu stări. Toate sunt listate în secțiunea Registru, niciunul nu e ales.',
    )
  })

  it('says a CUI outside the edition is outside the edition, never unregistered; an unpublished registry as a state', () => {
    const outside = buildCompanyProfileModel(companyProfile({ status: null, registry: registryStateEvidence(MOCK_REGISTRY_ENVELOPE, 'not_in_edition') }))
    expect(statusText(outside)).toBe('Fără profil în ediția ONRC')
    expect(statusNotice(outside)).toBe('Ediția ONRC afișată nu are un profil public calificat pentru acest CUI. Asta nu înseamnă că firma nu este înregistrată.')
    const unpublished = buildCompanyProfileModel(
      companyProfile({ status: null, registry: registryStateEvidence({ ...MOCK_REGISTRY_ENVELOPE, state: 'unpublished', editionId: null }, 'unpublished') }),
    )
    expect(statusText(unpublished)).toBe('Registru indisponibil')
    expect(statusNotice(unpublished)).toMatch(/nu are încă o ediție publicată.*nu sunt disponibile, nu lipsesc/u)
  })
})

describe('changes', () => {
  it('writes a change as a percent only where a percent does not lie', () => {
    expect(changeNote(100, 103.8, 2024)).toBe('+3,8% față de 2024')
    expect(changeNote(1_350, 1_000_000, 2024)).toBe('de 741 ori față de 2024')
    expect(changeNote(100, 1_250, 2024)).toBe('de 12,5 ori față de 2024')
    expect(changeNote(100, 100, 2024)).toBe('la fel ca în 2024')
    expect(changeNote(0, 100, 2024)).toBeNull()
    expect(changeNote(null, 100, 2024)).toBeNull()
  })

  it('says a net result that crossed zero in words', () => {
    const profit = financialYear(2024, { netProfit: 4_100_000 })
    const loss = financialYear(2025, { netProfit: 0, netLoss: 27_800_000 })
    expect(netChangeNote(profit, loss)).toBe(`în 2024: profit de ${lei('4,1 mil. lei')}`)
    expect(netChangeNote(loss, profit)).toBe(`în 2025: pierdere de ${lei('27,8 mil. lei')}`)
    expect(netChangeNote(financialYear(2024, { netProfit: 200 }), financialYear(2025, { netProfit: 150 }))).toBe('-25,0% față de 2024')
    expect(netChangeNote(null, loss)).toBeNull()
  })

  describe('compares one metric with itself: a held result’s profit never against a net result', () => {
    /** The 464d shape: a positive profit admitted, no typed loss, the result held for want of it. */
    const profitOnly = (year: number, profit: number) => {
      const base = financialYear(year, { turnover: 100, netProfit: profit, netLoss: null })
      return { ...base, qualification: admittedQualification(base, { net_result: 'held_profile' }) }
    }
    const result = (year: number, net: number) => financialYear(year, { turnover: 100, netProfit: net >= 0 ? net : 0, netLoss: net < 0 ? -net : 0 })

    it('compares two admitted profits as profits', () => {
      expect(netChangeNote(profitOnly(2024, 200), profitOnly(2025, 150))).toBe('-25,0% față de 2024')
    })

    it('says nothing from a profit to a result, a loss included', () => {
      // Profit-only 120 (result held), then a qualified result of -10: no percent and no „went into loss".
      expect(netChangeNote(profitOnly(2024, 120), result(2025, -10))).toBeNull()
      expect(netChangeNote(profitOnly(2024, 120), result(2025, 90))).toBeNull()
    })

    it('says nothing from a result to a profit', () => {
      expect(netChangeNote(result(2024, -10), profitOnly(2025, 120))).toBeNull()
      expect(netChangeNote(result(2024, 90), profitOnly(2025, 120))).toBeNull()
    })

    it('keeps the qualified results’ transitions', () => {
      expect(netChangeNote(result(2024, 4_100_000), result(2025, -27_800_000))).toBe(`în 2024: profit de ${lei('4,1 mil. lei')}`)
      expect(netChangeNote(result(2024, -27_800_000), result(2025, 4_100_000))).toBe(`în 2024: pierdere de ${lei('27,8 mil. lei')}`)
    })

    it('writes the business sentence from one metric only', () => {
      const lede = (years: readonly ReturnType<typeof financialYear>[]) => financialLede(buildCompanyProfileModel(companyProfile({ financials: [...years] })))
      expect(lede([profitOnly(2024, 200), profitOnly(2025, 150)])).toBe('În 2025, cifra de afaceri a rămas la fel, iar profitul net a scăzut cu 25,0%.')
      // Across the two metrics, only the turnover moves in the sentence.
      expect(lede([profitOnly(2024, 120), result(2025, -10)])).toBe('În 2025, cifra de afaceri a rămas la fel.')
      expect(lede([result(2024, -10), profitOnly(2025, 120)])).toBe('În 2025, cifra de afaceri a rămas la fel.')
      expect(lede([result(2024, 100), result(2025, -10)])).toBe('În 2025, cifra de afaceri a rămas la fel, iar firma a trecut pe pierdere.')
    })
  })

  it('counts people up and down', () => {
    expect(countChangeNote(7_207, 6_701, 2024)).toBe('-506 față de 2024')
    expect(countChangeNote(2, 2, 2024)).toBe('la fel ca în 2024')
    expect(countChangeNote(null, 2, 2024)).toBeNull()
  })
})

describe('financialLede', () => {
  it('compares the newest year with the one before, and counts a long run of losses', () => {
    const years = [2018, 2019, 2020, 2021, 2022, 2023, 2024].map((year) => financialYear(year, { turnover: 100, netProfit: 0, netLoss: 10 }))
    years.push(financialYear(2025, { turnover: 50, netProfit: 0, netLoss: 20 }))
    expect(financialLede(buildCompanyProfileModel(companyProfile({ financials: years })))).toBe(
      'În 2025, cifra de afaceri a scăzut cu 50,0%, iar pierderea a crescut. A încheiat cu pierdere 8 ani din cei 8 cu rezultat net admis.',
    )
  })

  it('says a newest statement is old news before anything else', () => {
    const model = buildCompanyProfileModel(companyProfile({ financials: [financialYear(2019, { turnover: 10, netProfit: 1 })] }))
    // The newest statement the data holds — not a claim that the company filed none since.
    expect(financialLede(model)).toBe('Ultimul bilanț disponibil aici este pe 2019.')
  })

  it('says nothing for a company that never filed', () => {
    expect(financialLede(buildCompanyProfileModel(companyProfile()))).toBeNull()
  })
})

describe('debtSentence', () => {
  const withBalance = (debts: number | null, totalEquity: number | null) =>
    debtSentence(buildCompanyProfileModel(companyProfile({ financials: [financialYear(2025, { summary: balanceSummary({ debts, totalEquity }) })] })))

  it('sets debts against equity, and says so when equity is gone', () => {
    expect(withBalance(10_500_000_000, 36_700_000_000)).toBe(`Datoriile, de ${lei('10,5 mld. lei')}, sunt 28,6% din capitalurile proprii.`)
    expect(withBalance(3_600_000_000, 673_300_000)).toBe(`Datoriile, de ${lei('3,6 mld. lei')}, sunt de 5,3 ori capitalurile proprii.`)
    expect(withBalance(38_900_000, -22_600_000)).toBe(`Datorii de ${lei('38,9 mil. lei')}, cu capitalurile proprii negative (${lei('-22,6 mil. lei')}).`)
    expect(withBalance(0, 10)).toBeNull()
  })
})

describe('public money', () => {
  const withMoney = (byFlowType: { flowType: string; totalRon: number | null; count: number }[], byYear: { year: number | null; flowType: string; totalRon: number | null; count: number }[]) =>
    buildCompanyProfileModel(companyProfile({ publicMoney: { totalRon: null, flowCount: 0, byFlowType, byYear } }))

  it('sums the published values without calling a contract a payment, and calls the sum a lower bound when some carry none', () => {
    const model = withMoney(
      [
        { flowType: 'procurement_contract', totalRon: 514_500_000, count: 70 },
        { flowType: 'direct_acquisition', totalRon: 3_400_000, count: 29 },
        { flowType: 'pnrr_payment', totalRon: null, count: 2 },
      ],
      [
        { year: 2016, flowType: 'procurement_contract', totalRon: 514_500_000, count: 70 },
        { year: 2025, flowType: 'direct_acquisition', totalRon: 3_400_000, count: 29 },
        { year: 2025, flowType: 'pnrr_payment', totalRon: null, count: 2 },
      ],
    )
    expect(moneyLede(model)).toBe(
      `Din 2016, firma apare în 70 de contracte, 29 de achiziții directe și 2 înregistrări de plată din bani publici, cu valori publicate de ${lei('517,9 mil. lei')}.` +
        ' Pentru contracte și achiziții directe, valoarea e cea atribuită, nu ce s-a plătit efectiv.' +
        ' 2 înregistrări nu au valoare publicată, deci suma e o limită de jos.',
    )
    expect(moneyPeriod(model)).toBe('2016–2025')
  })

  describe('the period of the direct purchases', () => {
    const contract = { flowType: 'procurement_contract', totalRon: 1_000_000, count: 4 }
    const direct = { flowType: 'direct_acquisition', totalRon: 5_000, count: 2 }
    const model = (flows: readonly { flowType: string; totalRon: number; count: number }[], firstYear: number, shown: boolean) =>
      buildCompanyProfileModel(
        companyProfile({
          publicMoney: {
            totalRon: null,
            flowCount: 0,
            byFlowType: [...flows],
            byYear: flows.map((flow) => ({ ...flow, year: flow.flowType === 'direct_acquisition' ? 2026 : firstYear })),
            directPurchases: { from: '2018-01-01', through: '2026-12-16', shown },
          },
        }),
      )

    it('is said in the sentence, and beside the figure only where other money goes back further', () => {
      const older = model([contract, direct], 2008, true)
      expect(moneyLede(older)).toContain('Achizițiile directe sunt numărate din 2018 până la 16 decembrie 2026; anii de dinainte nu intră în sume.')
      expect(moneyPeriod(older)).toBe('2008–2026, achizițiile directe din 2018')
      expect(moneyPeriod(model([contract, direct], 2019, true))).toBe('2019–2026')
      expect(moneyPeriod(model([direct], 2026, true))).toBe('2026')
    })

    it('says that none is shown only where that is so', () => {
      const none = model([contract], 2008, false)
      expect(noDirectPurchasesText(none)).toBe('Nu arătăm achiziții directe ale firmei din 2018 încoace; anii de dinainte nu sunt incluși.')
      expect(moneyLede(none)).not.toMatch(/achizițiile directe sunt numărate/iu)
      expect(moneyPeriod(none)).toBe('2008')
      expect(noDirectPurchasesText(model([direct], 2026, true))).toBeNull()
      // No period stated: nothing is said of it.
      expect(noDirectPurchasesText(buildCompanyProfileModel(companyProfile()))).toBeNull()
      expect(noPublicMoneyText(buildCompanyProfileModel(companyProfile()))).toBe('Nu arătăm contracte publice, plăți din PNRR sau achiziții directe ale firmei.')
    })

    it('says how many listed records are in no sum', () => {
      expect(recordsOutsideSumText({ count: 121, withValue: 97 })).toBe('Alte 24 de înregistrări nu intră în sumă: refuzate, expirate sau fără valoare confirmată.')
      expect(recordsOutsideSumText({ count: 98, withValue: 97 })).toBe('O altă înregistrare nu intră în sumă: refuzată, expirată sau fără valoare confirmată.')
      expect(recordsOutsideSumText({ count: 3, withValue: 0 })).toBe('3 înregistrări nu intră în sumă: refuzate, expirate sau fără valoare confirmată.')
      expect(recordsOutsideSumText({ count: 5, withValue: 5 })).toBeNull()
      expect(recordsOutsideSumText({ count: 5, withValue: null })).toBeNull()
    })
  })

  it('says a period with records of no year apart', () => {
    const model = withMoney([{ flowType: 'direct_acquisition', totalRon: 168_068, count: 547 }], [
      { year: 2023, flowType: 'direct_acquisition', totalRon: 100_000, count: 400 },
      { year: null, flowType: 'direct_acquisition', totalRon: 68_068, count: 147 },
    ])
    expect(moneyPeriod(model)).toBe('2023 și fără an')
    expect(moneyLede(model)).toBe(
      `Firma apare în 547 de achiziții directe din bani publici, cu valori publicate de ${lei('168.068 lei')}; o parte nu are an în sursă.` +
        ' Pentru contracte și achiziții directe, valoarea e cea atribuită, nu ce s-a plătit efectiv.',
    )
  })

  it('says no period when the source gives no years, rather than records with no year', () => {
    const model = withMoney([{ flowType: 'pnrr_payment', totalRon: 90_000, count: 3 }], [])
    expect(moneyLede(model)).toBe(`Firma apare în 3 înregistrări de plată din bani publici, cu valori publicate de ${lei('90.000 lei')}.`)
  })

  it('says payment records are payment records, and no amount when none was published', () => {
    const paid = withMoney([{ flowType: 'pnrr_payment', totalRon: 90_000, count: 3 }], [{ year: 2024, flowType: 'pnrr_payment', totalRon: 90_000, count: 3 }])
    expect(moneyLede(paid)).toBe(`În 2024, firma apare în 3 înregistrări de plată din bani publici, cu valori publicate de ${lei('90.000 lei')}.`)
    const unvalued = withMoney([{ flowType: 'pnrr_payment', totalRon: 0, count: 2 }], [{ year: 2024, flowType: 'pnrr_payment', totalRon: 0, count: 2 }])
    expect(moneyLede(unvalued)).toBe('Firma apare în 2 înregistrări de plată din bani publici, fără nicio valoare publicată.')
  })

  it('counts PNRR payments as payment records, and says why several records can be one payment', () => {
    expect([1, 3, 20].map((value) => flowCount('pnrr_payment', value))).toEqual(['1 înregistrare de plată', '3 înregistrări de plată', '20 de înregistrări de plată'])
    expect(flowCount('budget_execution', 3)).toBe('3 plăți')
    expect(flowLabel('pnrr_payment')).toBe('Plăți PNRR (sume publicate de minister)')
    const paid = (records: number) => withMoney([{ flowType: 'pnrr_payment', totalRon: 90_000, count: records }], [])
    expect(pnrrBatchesText(paid(1))).toBe('Ministerul publică plățile PNRR în tranșe: cele mai recente pot lipsi.')
    expect(pnrrBatchesText(paid(0))).toBeNull()
    expect(pnrrBatchesText(withMoney([{ flowType: 'procurement_contract', totalRon: 90_000, count: 3 }], []))).toBeNull()
    expect(pnrrCorrectionText(paid(3))).toBe('O plată corectată poate apărea în mai multe înregistrări: plata, anularea ei și plata corectată.')
    expect(pnrrCorrectionText(paid(1))).toBeNull()
    expect(pnrrCorrectionText(withMoney([{ flowType: 'procurement_contract', totalRon: 90_000, count: 3 }], []))).toBeNull()
  })

  it('explains a year below zero only where PNRR payments make one', () => {
    const years = (flowType: string, second: number) =>
      withMoney([{ flowType, totalRon: 500, count: 3 }], [
        { year: 2023, flowType, totalRon: 1_000, count: 2 },
        { year: 2024, flowType, totalRon: second, count: 1 },
      ])
    expect(negativeYearText(years('pnrr_payment', -500))).toBe('Un an poate fi negativ: ministerul retrage uneori, printr-o corecție, plăți din anii anteriori.')
    expect(negativeYearText(years('pnrr_payment', 500))).toBeNull()
    expect(negativeYearText(years('budget_execution', -500))).toBeNull()
  })

  it('says nothing about money a company never received', () => {
    expect(moneyLede(buildCompanyProfileModel(companyProfile()))).toBeNull()
  })

  it('says a sum across awards and other records is a record-value sum, the number unchanged (CQA-09)', () => {
    const mixed = withMoney(
      [
        { flowType: 'procurement_contract', totalRon: 1_000_000, count: 4 },
        { flowType: 'pnrr_payment', totalRon: 250_000, count: 2 },
      ],
      [],
    )
    expect(mixed.money.received).toBe(1_250_000)
    expect(moneyLede(mixed)).toBe(
      `Firma apare în 4 contracte și 2 înregistrări de plată din bani publici, cu valori publicate de ${lei('1,3 mil. lei')}.` +
        ' Pentru contracte și achiziții directe, valoarea e cea atribuită, nu ce s-a plătit efectiv.' +
        ' Suma adună valori din instrumente diferite, fără verificare de dubluri între ele: nu e un total de bani încasați.',
    )
    // Awards alone, or payments alone, are no mix: the sentence stays out.
    expect(moneyLede(withMoney([{ flowType: 'procurement_contract', totalRon: 1_000_000, count: 4 }, { flowType: 'direct_acquisition', totalRon: 5_000, count: 1 }], []))).not.toMatch(/instrumente diferite/u)
    expect(moneyLede(withMoney([{ flowType: 'pnrr_payment', totalRon: 250_000, count: 2 }], []))).not.toMatch(/instrumente diferite/u)
  })

  describe("names the figure by what it adds up, and only that (CSEO-011)", () => {
    it('leaves PNRR commitments out of the name, as they are out of the sum', () => {
      const petrom = withMoney(
        [
          { flowType: 'procurement_contract', totalRon: 1_609_849_971.54, count: 120 },
          { flowType: 'direct_acquisition', totalRon: 133_070_483.01, count: 900 },
          { flowType: 'pnrr_commitment', totalRon: 822_500_000, count: 3 },
        ],
        [],
      )
      expect(petrom.money.received).toBeCloseTo(1_742_920_454.55, 2)
      expect(moneyFigureLabel(petrom)).toBe('Valori din contracte și achiziții directe')
    })

    it('names every receipt with a published amount, in a fixed order, and none without one', () => {
      const all = withMoney(
        [
          { flowType: 'budget_execution', totalRon: 10, count: 1 },
          { flowType: 'pnrr_payment', totalRon: 30, count: 1 },
          { flowType: 'direct_acquisition', totalRon: 40, count: 1 },
          { flowType: 'procurement_contract', totalRon: 50, count: 1 },
        ],
        [],
      )
      expect(all.money.received).toBe(130)
      expect(moneyFigureLabel(all)).toBe('Valori din contracte, achiziții directe, plăți PNRR și plăți din buget')
      // A record with no published amount adds nothing to the sum, so it is not named; a reversal adds, so it is.
      const someUnvalued = withMoney(
        [
          { flowType: 'procurement_contract', totalRon: 0, count: 4 },
          { flowType: 'pnrr_payment', totalRon: -500, count: 1 },
        ],
        [],
      )
      expect(someUnvalued.money.received).toBe(-500)
      expect(moneyFigureLabel(someUnvalued)).toBe('Valori din plăți PNRR')
    })

    it('shows no figure for commitments alone, or for receipts with no published amount', () => {
      const publicFigure = (model: ReturnType<typeof withMoney>) => companyFigures(model, { business: 'afacerea', money: 'bani-publici' }).find((fact) => fact.key === 'public')
      expect(publicFigure(withMoney([{ flowType: 'pnrr_commitment', totalRon: 822_500_000, count: 3 }], []))).toBeUndefined()
      expect(publicFigure(withMoney([{ flowType: 'procurement_contract', totalRon: null, count: 4 }, { flowType: 'direct_acquisition', totalRon: 0, count: 2 }], []))).toBeUndefined()
      expect(publicFigure(withMoney([{ flowType: 'direct_acquisition', totalRon: 5_000, count: 2 }], []))?.label).toBe('Valori din achiziții directe')
    })
  })

  it('names an institution SEAP published without a name by what it has', () => {
    expect(institutionName('  ', '29469839')).toBe('Instituție fără nume publicat (CUI 29469839)')
    expect(institutionName(null, null)).toBe('Instituție fără nume publicat')
    expect(institutionName('COMUNA BREBENI', '1')).toBe('COMUNA BREBENI')
  })
})

describe('qualification in words (CD-14)', () => {
  /** A statement as the evaluator held it: these statuses over the admitted defaults. */
  const held = (year: number, values: Parameters<typeof financialYear>[1], statuses: Parameters<typeof admittedQualification>[1]) => {
    const base = financialYear(year, values)
    return { ...base, qualification: admittedQualification(base, statuses) }
  }

  it('compares nothing held, nothing across policies, and counts losses only among reported results', () => {
    const before = financialYear(2024, { turnover: 100, netProfit: 0, netLoss: 10 })
    const turnoverHeld = held(2025, { turnover: 50, netProfit: 0, netLoss: 20 }, { turnover: 'held_observation' })
    // No turnover movement from a held turnover; the sentence has nothing else to stand on.
    expect(financialLede(buildCompanyProfileModel(companyProfile({ financials: [before, turnoverHeld] })))).toBeNull()
    const otherPolicy = { ...financialYear(2025, { netProfit: 0, netLoss: 20 }), qualification: { ...financialYear(2025, { netProfit: 0, netLoss: 20 }).qualification, policySha256: 'b2'.repeat(32) } }
    expect(netChangeNote(before, otherPolicy)).toBeNull()
    const years = [2018, 2019, 2020, 2021].map((year) => financialYear(year, { turnover: 100, netProfit: 0, netLoss: 10 }))
    years.push(held(2022, { turnover: 100, netProfit: 0, netLoss: 10 }, { net_loss: 'held_observation', net_result: 'held_component' }))
    years.push(financialYear(2023, { turnover: 50, netProfit: 0, netLoss: 20 }))
    // Six statements, five reported results: the held 2022 is neither a loss nor a profit here,
    // and the sentence says its count is of the admitted results, and how many it leaves out (D1-C04).
    expect(financialLede(buildCompanyProfileModel(companyProfile({ financials: years })))).toBe(
      'Ultimul bilanț disponibil aici este pe 2023. În 2023, cifra de afaceri a scăzut cu 50,0%. A încheiat cu pierdere 5 ani din cei 5 cu rezultat net admis. Rezultatul net al încă unui bilanț nu e numărat: lipsește, e reținut, nu a fost calificat sau ține de altă politică.',
    )
    // A statement on another basis is left out of the count the same way.
    const rebased = years.map((year) => (year.fiscalYear === 2018 ? { ...year, qualification: { ...year.qualification, releaseId: '1' } } : year))
    expect(financialLede(buildCompanyProfileModel(companyProfile({ financials: rebased })))).toBe(
      'Ultimul bilanț disponibil aici este pe 2023. În 2023, cifra de afaceri a scăzut cu 50,0%. A încheiat cu pierdere 4 ani din cei 4 cu rezultat net admis. Rezultatul net al altor 2 bilanțuri nu e numărat: lipsește, e reținut, nu a fost calificat sau ține de altă politică.',
    )
  })

  it('says the loss count is of the admitted results in English too (D1-C04)', () => {
    // A live entry of the English catalog, not an obsolete `#~` one.
    const catalog = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
    const entry = (source: RegExp) => catalog.split('\n\n').find((block) => source.test(block))
    expect(entry(/^msgid "\{lossYears, plural, one \{A încheiat cu pierdere un an din cei \{counted\} cu rezultat net admis/m)).toMatch(
      /msgstr "\{lossYears, plural, one \{It made a loss in one of the \{counted\} years with an admitted net result\.\} other \{It made a loss in # of the \{counted\} years with an admitted net result\.\}\}"/,
    )
    expect(entry(/^msgid "\{uncounted, plural, one \{Rezultatul net al încă unui bilanț nu e numărat/m)).toMatch(/msgstr "\{uncounted, plural, one \{The net result of one more statement is not counted: .*other \{The net results of # more statements are not counted: /)
  })

  it('sets no ratio on a held balance value', () => {
    const debtsHeld = held(2025, { summary: balanceSummary({ debts: 10, totalEquity: 5 }) }, { debts: 'held_observation' })
    expect(debtSentence(buildCompanyProfileModel(companyProfile({ financials: [debtsHeld] })))).toBeNull()
    const equityHeld = held(2025, { summary: balanceSummary({ debts: 10, totalEquity: 5 }) }, { total_equity: 'held_profile' })
    expect(debtSentence(buildCompanyProfileModel(companyProfile({ financials: [equityHeld] })))).toBe(`Datorii de ${lei('10 lei')} la sfârșitul lui 2025.`)
  })

  it('names the policy and a statement it could not assess', () => {
    const model = buildCompanyProfileModel(companyProfile({ financials: [financialYear(2025, { turnover: 5 })] }))
    expect(qualificationLede(model)).toBe(
      'Cifrele, graficele și comparațiile folosesc doar valorile admise de politica de calificare companies-analytics-admission-2026-10-02-q1, aprobată pe 2026-10-02. Admisă înseamnă extrasă și încadrată după regulile politicii, nu verificată economic.',
    )
    expect(notAssessedNotice(model)).toBeNull()
    const unassessed = buildCompanyProfileModel(
      companyProfile({ financials: [{ ...financialYear(2025, { turnover: 5 }), qualification: notAssessed('qualification_unavailable') }] }),
    )
    expect(qualificationLede(unassessed)).toBeNull()
    expect(notAssessedNotice(unassessed)).toBe(
      'Bilanțul pe 2025 nu a putut fi calificat (calificarea nu este disponibilă acum): valorile lui sunt cele publicate de sursă și nu intră în cifre, grafice sau comparații.',
    )
    expect(metricStatusLabel('held_observation')).toBe('reținută după verificare')
    expect(metricStatusLabel(null)).toBe('necalificată')
    expect(notAssessedLabel('a-reason-from-the-future')).toBe('politica de calificare nu poate fi aplicată')
  })

  it('names the basis of the series, the statements outside it, and each statement’s state (D1-C01, D1-C03)', () => {
    const years = [2021, 2022, 2023].map((year) => financialYear(year, { turnover: 10 }))
    const unassessedNewest = buildCompanyProfileModel(
      companyProfile({ financials: [...years, { ...financialYear(2024, { turnover: 5 }), qualification: notAssessed('qualification_unavailable') }] }),
    )
    // The series still stand on 2021–2023: the page names their policy, and the newest's state.
    expect(qualificationLede(unassessedNewest)).toMatch(/politica de calificare companies-analytics-admission-2026-10-02-q1/u)
    expect(notAssessedNotice(unassessedNewest)).toMatch(/^Bilanțul pe 2024 nu a putut fi calificat/u)
    expect(otherBasisNotice(unassessedNewest)).toBeNull()
    expect(unassessedNewest.qualification.statements.map(statementStateLabel)).toEqual([
      'necalificat (calificarea nu este disponibilă acum)',
      'toate valorile admise',
      'toate valorile admise',
      'toate valorile admise',
    ])

    const rebased = buildCompanyProfileModel(
      companyProfile({ financials: years.map((year) => (year.fiscalYear < 2023 ? { ...year, qualification: { ...year.qualification, policySha256: 'b2'.repeat(32) } } : year)) }),
    )
    expect(otherBasisNotice(rebased)).toBe(
      'Bilanțurile pe 2021–2022 au fost calificate după altă politică sau altă ediție a datelor: nu intră în grafice, comparații și numărătoarea pierderilor alături de ceilalți ani; valorile lor sunt în tabel, estompate.',
    )
    expect(rebased.qualification.statements.map(statementStateLabel)).toEqual([
      'toate valorile admise',
      'calificat după altă politică sau altă ediție a datelor',
      'calificat după altă politică sau altă ediție a datelor',
    ])
    expect(statementPublisherLabel('mfp')).toBe('Ministerul Finanțelor')
    expect(statementPublisherLabel(null)).toBe('sursă nenumită')
  })

  it('names the size by reported headcount and its statement, never as an SME or tax class (CQA-05)', () => {
    expect((['none', 'micro', 'small', 'medium', 'large'] as const).map((size) => sizeClassLabel(size, 2024))).toEqual([
      '0 salariați raportați în bilanțul pe 2024',
      '1–9 salariați raportați în bilanțul pe 2024',
      '10–49 de salariați raportați în bilanțul pe 2024',
      '50–249 de salariați raportați în bilanțul pe 2024',
      '250 de salariați sau mai mulți, raportați în bilanțul pe 2024',
    ])
  })

  it('says what long-format-only years are not, and nothing when none is known or the API cannot say', () => {
    const statement = (fiscalYear: number) => ({ fiscalYear, publisher: 'mfp' as const, filerClass: 'ir', sourceSnapshotId: `mfp:p:${fiscalYear}:r`, resourceUrl: null })
    const notice = (longFormStatements: NonNullable<Parameters<typeof companyProfile>[0]>['longFormStatements']) => longFormNotice(buildCompanyProfileModel(companyProfile({ longFormStatements })))
    expect(notice([statement(2018), statement(2017), statement(2015)])).toBe(
      'Bilanțurile pe 2015, 2017–2018 sunt înregistrate sub acest CUI doar în format lung: pagina nu le citește valorile, așa că nu intră în tabel, grafice sau comparații. Nu sunt ani fără bilanț.',
    )
    expect(notice([statement(2013)])).toBe(
      'Bilanțul pe 2013 e înregistrat sub acest CUI doar în format lung: pagina nu îi citește valorile, așa că nu intră în tabel, grafice sau comparații. Nu e un an fără bilanț.',
    )
    for (const unknownOrNone of [undefined, null, []]) expect(notice(unknownOrNone)).toBeNull()
    // OMV's seven years are Romanian „few": the plural form falls back to the many-years sentence.
    const before = i18n.locale
    i18n.activate('ro')
    try {
      expect(notice([2018, 2017, 2016, 2015, 2014, 2013, 2012].map(statement))).toMatch(/^Bilanțurile pe 2012–2018 sunt înregistrate sub acest CUI doar în format lung: .* Nu sunt ani fără bilanț\.$/u)
    } finally {
      i18n.activate(before)
    }
  })

  it('explains a held derived net without a value, apart from its published components (D1-C02)', () => {
    const fourSixFour = held(2024, { netProfit: 120, employees: 7 }, { gross_loss: 'held_profile', net_loss: 'missing', net_result: 'held_profile' })
    const [statement] = buildCompanyProfileModel(companyProfile({ financials: [fourSixFour] })).qualification.statements
    // Every published value admitted, the derived net held: the heading says both.
    expect(statementStateLabel(statement!)).toBe('valorile publicate admise; rezultatul net reținut')
    expect(statement?.netResult).toEqual({ status: 'held_profile', value: null })
    expect(netResultStatusLabel('held_profile')).toBe('reținut: pentru această formă de bilanț nu se calculează din profit și pierdere')
    expect(netResultStatusLabel('held_component')).toBe('reținut: profitul sau pierderea publicată e reținută')
    // No typed value is no proof of an unpublished one.
    expect(netResultStatusLabel('missing')).toBe('nu se poate calcula: nici profitul, nici pierderea nu sunt disponibile aici')
    const heldTurnover = held(2024, { turnover: 1, employees: 2 }, { turnover: 'held_observation' })
    expect(statementStateLabel(buildCompanyProfileModel(companyProfile({ financials: [heldTurnover] })).qualification.statements[0]!)).toBe(
      '1 valoare ținută în afara cifrelor',
    )
    // A held value and the derived net held with it: both said, the net never counted as a published value.
    const heldLoss = held(2024, { turnover: 1, netProfit: 0, netLoss: 10 }, { net_loss: 'held_observation', net_result: 'held_component' })
    expect(statementStateLabel(buildCompanyProfileModel(companyProfile({ financials: [heldLoss] })).qualification.statements[0]!)).toBe(
      '1 valoare ținută în afara cifrelor; rezultatul net reținut',
    )
  })
})
