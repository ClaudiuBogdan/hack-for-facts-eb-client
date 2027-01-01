import { i18n } from '@lingui/core'
import { describe, expect, it, vi } from 'vitest'
import type { SupplierAwardsState, SupplierProfile } from './supplier-model'
import type { ContractPicture } from './supplier-awards-model'
import {
  clientsLede,
  contractsStateText,
  firstSaleText,
  headFacts,
  headLead,
  headSentence,
  noRowsText,
  partnersLede,
  steadyLede,
  uncountedYearsText,
  whereLede,
} from './supplier-text'
import { consortiumContracts, supplierAwards, supplierContracts, supplierProfile, supplierViewOf } from './supplier.fixture'
import { recentPeriod, yearPeriod } from './profile-period.fixture'

// Numbers follow the page's language: Romanian here.
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const NBSP = ' '
const none = { count: 0, valued: 0, value: null, clients: 0, clientsAtLeast: false }

/** The view with its contract awards read as `picture`. */
const read = (profile: Partial<SupplierProfile>, picture: ContractPicture = supplierContracts()) => supplierViewOf(profile, { status: 'ready', awards: supplierAwards(picture) })
const unread = (profile: Partial<SupplierProfile>, state: SupplierAwardsState) => supplierViewOf(profile, state)

describe('contractsStateText', () => {
  it('says why no contract award is shown, never that there is none', () => {
    expect(contractsStateText(unread({}, { status: 'pending' }))).toBe('Contractele câștigate printr-o procedură se încarcă.')
    expect(contractsStateText(unread({}, { status: 'missing' }))).toBe('Pentru acest cod fiscal nu sunt listate contracte atribuite printr-o procedură.')
    expect(contractsStateText(unread({}, { status: 'off' }))).toBe('Contractele câștigate printr-o procedură nu pot fi citite acum.')
    expect(contractsStateText(unread({}, { status: 'failed' }))).toBe('Contractele câștigate printr-o procedură nu pot fi citite acum.')
    expect(contractsStateText(read({}))).toBeNull()
  })

  it('takes a period before the floor from the API’s floor, not a year written in the client', () => {
    const before = supplierViewOf({}, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { beforeFloor: true, window: { floor: '2018-01-01', from: '2018-01-01', to: '2017-12-31' } }) })
    expect(contractsStateText(before)).toBe('Contractele atribuite înainte de 2018 nu sunt încă publicate.')
  })
})

describe('headSentence', () => {
  it('says what the firm sold directly and won in the year', () => {
    expect(headSentence(read({}))).toBe(`În 2025 a vândut direct de 4,8${NBSP}mil.${NBSP}lei, fără TVA, la 5 instituții și a câștigat 1 contract sau acord-cadru.`)
  })

  it('counts the awards won with others, when every award was read', () => {
    const profile = read({ period: yearPeriod(2024), direct: none }, consortiumContracts())
    expect(headSentence(profile)).toBe('În 2024 a câștigat 16 contracte și acorduri-cadru, 14 în asociere.')
    // Past the awards read the rest cannot be told apart.
    expect(headSentence(read({ period: yearPeriod(2024), direct: none }, { ...consortiumContracts(), count: 400, scanned: 100, complete: false }))).toBe('În 2024 a câștigat 400 de contracte și acorduri-cadru.')
  })

  it('says when every award was won with others, or one', () => {
    expect(headSentence(read({ period: yearPeriod(2024), direct: none }, { ...consortiumContracts(), together: 16 }))).toBe('În 2024 a câștigat 16 contracte și acorduri-cadru, toate în asociere.')
    expect(headSentence(read({ period: yearPeriod(2024), direct: none }, { ...consortiumContracts(), together: 1 }))).toBe('În 2024 a câștigat 16 contracte și acorduri-cadru, unul în asociere.')
  })

  it('says a period partly before the floor with none of its published awards, never that the firm sold nothing', () => {
    const clipped = supplierViewOf({ direct: none }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { clipped: true }) })
    expect(headSentence(clipped)).toBe('Nicio achiziție directă în 2025 și niciun contract atribuit publicat; contractele se numără de la 1 ianuarie 2021.')
  })

  it('says a year with no sale, and a firm that never sold since 2018', () => {
    expect(headSentence(read({ direct: none }, supplierContracts({ count: 0 })))).toBe('Nu a vândut nimic instituțiilor publice prin SEAP în 2025.')
    // Every year since 2018 counted, none with an award: only then never a supplier.
    const whole = Array.from({ length: 8 }, (_, index) => ({ year: 2018 + index, value: null, count: 0 }))
    expect(headSentence(supplierViewOf({ direct: none, directYears: [] }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { years: whole }) }))).toBe(
      'Nu apare ca furnizor în achizițiile publice (SEAP) din 2018 încoace.',
    )
    // Awards counted from 2021 only (the floor): nothing is said of the years before.
    const fromFloor = whole.filter((point) => point.year >= 2021)
    expect(headSentence(supplierViewOf({ direct: none, directYears: [] }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { years: fromFloor }) }))).toBe(
      'Nu apare în achizițiile directe (SEAP) din 2018 încoace, nici în contractele atribuite numărate din 2021.',
    )
    // A period with an award outside the years counted is never one without records.
    expect(headSentence(supplierViewOf({ direct: none, directYears: [] }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 2 }), { years: [] }) }))).toBe('În 2025 a câștigat 2 contracte și acorduri-cadru.')
  })

  it('says contract awards not read as they stand, beside the direct purchases', () => {
    expect(headSentence(unread({}, { status: 'pending' }))).toBe(
      `În 2025 a vândut direct de 4,8${NBSP}mil.${NBSP}lei, fără TVA, la 5 instituții. Contractele câștigate printr-o procedură se încarcă.`,
    )
    // A firm with no direct purchase in the year (a firm seen only in awards, PROC-KPZ4) is never called one that sold nothing.
    expect(headSentence(unread({ direct: none }, { status: 'missing' }))).toBe('Nicio achiziție directă în 2025. Pentru acest cod fiscal nu sunt listate contracte atribuite printr-o procedură.')
    expect(headSentence(unread({ direct: none, directYears: [] }, { status: 'failed' }))).toBe(
      'Nu apare în achizițiile directe (SEAP) din 2018 încoace. Contractele câștigate printr-o procedură nu pot fi citite acum.',
    )
  })
})

describe('clientsLede', () => {
  it('states the largest clients’ share and the firm’s weight for the institution it mattered most to', () => {
    expect(clientsLede(read({}))).toBe(
      'Orasul Otopeni a cumpărat 61% din valoarea vânzărilor directe ale firmei din 2025; primele trei instituții, 89%. Pentru Gradinita Nr 1 Otopeni, firma a fost cel mai mare furnizor direct: 29% din achizițiile ei directe.',
    )
  })

  it('says „all” only of a client with every leu, and never rounds a part up to 100%', () => {
    const [top] = supplierProfile().directClients.rows
    const direct = supplierProfile().direct
    // The institution's purchases against the period's: „all" is decided by the two counts, never by the share.
    const only = (share: number, count = top!.count) => clientsLede(read({ direct: { ...direct, count: top!.count + (top!.count - count) }, directClients: { rankedBy: 'value', rows: [{ ...top!, count, share }] }, weights: new Map() }))
    expect(only(1)).toBe('Toate achizițiile directe din 2025 au venit de la Orasul Otopeni.')
    // One purchase is another institution's: no „all", whatever the arithmetic made of the share.
    expect(only(0.9999999995, top!.count - 1)).toBe('Orasul Otopeni a cumpărat 99,9% din valoarea vânzărilor directe ale firmei din 2025.')
    expect(only(1, top!.count - 1)).toBe('Orasul Otopeni a cumpărat 100% din valoarea vânzărilor directe ale firmei din 2025.')
    expect(only(0.996, top!.count - 1)).toBe('Orasul Otopeni a cumpărat 99,6% din valoarea vânzărilor directe ale firmei din 2025.')
    expect(only(0.61, top!.count - 1)).toBe('Orasul Otopeni a cumpărat 61% din valoarea vânzărilor directe ale firmei din 2025.')
  })

  it('reads a firm that sells only through contracts by its awards', () => {
    const profile = read({ direct: none, directClients: { rankedBy: 'value', rows: [] }, weights: new Map() }, consortiumContracts())
    expect(clientsLede(profile)).toBe('Compania Regională de Apă Bacău SA i-a atribuit 11 contracte și acorduri-cadru în 2025, cele mai multe.')
  })

  it('says a ranking of the largest awards as such', () => {
    const profile = read({ direct: none, directClients: { rankedBy: 'value', rows: [] }, weights: new Map() }, { ...consortiumContracts(), count: 400, scanned: 100, complete: false })
    expect(clientsLede(profile)).toBe('Dintre cele mai mari 100 de contracte și acorduri-cadru din 2025, Compania Regională de Apă Bacău SA i-a atribuit 11 contracte și acorduri-cadru.')
  })

  it('says „all" of one client only when its awards are every award of the period', () => {
    const one = { ...consortiumContracts(), count: 3, scanned: 3, clients: [{ code: '2665900', label: 'Compania Regională de Apă Bacău SA', authority: true, count: 2, share: 2 / 3 }] }
    const profile = read({ direct: none, directClients: { rankedBy: 'value', rows: [] }, weights: new Map() }, one)
    expect(clientsLede(profile)).toBe('Compania Regională de Apă Bacău SA i-a atribuit 2 contracte și acorduri-cadru în 2025.')
  })

  it('says nothing of a weight under a tenth', () => {
    expect(clientsLede(read({ weights: new Map([['4364446', { share: 0.08, first: false }]]) }))).not.toContain('Pentru')
  })
})

describe('steadyLede', () => {
  it('names the institution that bought almost every year', () => {
    const view = read({})
    expect(steadyLede(view, view.clientYears)).toBe('Orasul Otopeni a cumpărat direct de la firmă în aproape fiecare an din 2019–2025.')
  })
})

describe('whereLede', () => {
  it('says how much came from the firm’s own county, and from how many others', () => {
    expect(whereLede(read({}))).toBe('Instituțiile din județul Ilfov, județul firmei, au cumpărat 85% din valoarea vânzărilor ei directe; restul, cele din alt județ.')
    const three = read({
      directCounties: [
        { code: 'IF', count: 10, value: 4_000_000, share: 0.8 },
        { code: 'DB', count: 1, value: 500_000, share: 0.1 },
        { code: 'B', count: 1, value: 500_000, share: 0.1 },
      ],
    })
    expect(whereLede(three)).toContain('restul, cele din alte 2 județe.')
  })

  it('says „all" only when the one county holds every award', () => {
    const partly = read({ directCounties: [], direct: none }, { ...consortiumContracts(), counties: [{ code: 'B', count: 20, value: null, share: 0.95 }] })
    expect(whereLede(partly)).not.toContain('Toate instituțiile')
  })

  it('says where the largest awards came from, no share, when not every award was read', () => {
    const view = read({ registry: null, direct: none, directCounties: [] }, { ...consortiumContracts(), count: 140, scanned: 100, complete: false, counties: [{ code: 'BC', count: 100, value: null, share: 1 }] })
    expect(whereLede(view)).toBe('Dintre cele mai mari 100 de contracte din 2025, cele mai multe sunt de la instituții din Bacău.')
  })

  it('says „all" of one county only when its awards are every award of the period', () => {
    const view = read({ registry: null, direct: none, directCounties: [] }, { ...consortiumContracts(), count: 3, scanned: 3, counties: [{ code: 'BC', count: 2, value: null, share: 1 }] })
    expect(whereLede(view)).not.toContain('Toate')
  })

  it('reads a firm with no direct purchase by its awards', () => {
    const view = read({ registry: null, direct: none, directCounties: [] }, consortiumContracts())
    expect(whereLede(view)).toBe('A câștigat contracte de la instituții din 2 județe; cele mai multe, din Bacău.')
  })

  it('names no leading county on a tie (Sol review, step 1)', () => {
    const tie = [
      { code: 'BC', count: 2, value: null, share: 0.5 },
      { code: 'CJ', count: 2, value: null, share: 0.5 },
    ]
    const whole = read({ registry: null, direct: none, directCounties: [] }, { ...consortiumContracts(), count: 4, scanned: 4, counties: tie })
    expect(whereLede(whole)).toBe('A câștigat contracte de la instituții din 2 județe.')
    const largest = read({ registry: null, direct: none, directCounties: [] }, { ...consortiumContracts(), count: 140, scanned: 100, complete: false, counties: tie })
    expect(whereLede(largest)).not.toContain('cele mai multe')
  })

  it('says the home county’s share, and nothing of „the rest", when some awards have no county (Sol review, step 1)', () => {
    const view = read(
      { direct: none, directCounties: [] },
      { ...consortiumContracts(), count: 10, scanned: 10, counties: [{ code: 'IF', count: 6, value: null, share: 0.6 }, { code: 'BC', count: 2, value: null, share: 0.2 }] },
    )
    expect(whereLede(view)).toBe('60% din contracte au venit de la instituții din județul Ilfov, județul firmei.')
  })
})

describe('partnersLede', () => {
  it('counts the awards won in a consortium and names the partner seen most', () => {
    expect(partnersLede(read({ period: yearPeriod(2024) }, consortiumContracts()))).toBe(
      '14 din cele 16 au fost câștigate împreună cu alți câștigători, în asociere. Cel mai des, cu Dexamart: de 6 ori.',
    )
    expect(partnersLede(read({}))).toBeNull()
    expect(partnersLede(read({}, { ...consortiumContracts(), together: 16 }))).toContain('Toate cele 16 au fost câștigate împreună cu alți câștigători, în asociere.')
  })

  it('counts its partners’ shared awards by times, whatever kind each is', () => {
    const [partner] = consortiumContracts().partners
    const once = { ...consortiumContracts(), partners: ['1', '2'].map((key) => ({ ...partner!, key, contracts: 1 })) }
    expect(partnersLede(read({}, once))).toContain('Partenerii cu cod fiscal sunt 2 firme, fiecare o singură dată.')
    // A foreign partner has no Romanian code: it is not counted among those with one.
    const foreign = { ...partner!, key: 'foreign:TR:ANKARA YAPI A.S.', link: null, contracts: 1 }
    expect(partnersLede(read({}, { ...once, partners: [...once.partners, foreign] }))).toContain('Partenerii cu cod fiscal sunt 2 firme, fiecare o singură dată.')
    expect(partnersLede(read({}, { ...once, partners: [once.partners[0]!, foreign] }))).not.toContain('cod fiscal')
    expect(partnersLede(read({}, { ...consortiumContracts(), partners: [{ ...partner!, contracts: 25 }] }))).toContain('Cel mai des, cu Dexamart: de 25 de ori.')
  })

  it('says the read covered only the largest awards', () => {
    const profile = read({ period: yearPeriod(2024) }, { ...consortiumContracts(), count: 400, scanned: 100, complete: false })
    expect(partnersLede(profile)).toContain('Dintre cele mai mari 100 de contracte și acorduri-cadru din 2024, 14 au fost câștigate împreună cu alți câștigători')
  })

  it('says one award in the singular', () => {
    const one = (overrides: Partial<ContractPicture>) => partnersLede(read({ period: yearPeriod(2025) }, { ...consortiumContracts(), together: 1, ...overrides }))
    expect(one({ count: 137, scanned: 100, complete: false })).toContain('Dintre cele mai mari 100 de contracte și acorduri-cadru din 2025, unul a fost câștigat împreună cu alți câștigători, în asociere.')
    expect(one({})).toContain('Unul din cele 16 a fost câștigat împreună cu alți câștigători, în asociere.')
    expect(one({ count: 1, scanned: 1 })).toContain('Singurul contract sau acord-cadru din 2025 a fost câștigat împreună cu alți câștigători, în asociere.')
  })
})

describe('the last twelve months', () => {
  it('says them with their months in the head, and a floor of institutions as one', () => {
    const profile = read({ period: recentPeriod('2026-05'), direct: { count: 1_496, valued: 1_496, value: 55_700_000, clients: 100, clientsAtLeast: true } })
    expect(headSentence(profile)).toMatch(/^În ultimele 12 luni \(iunie 2025 – mai 2026\) a vândut direct de 55,7\smil\.\slei, fără TVA, la peste 100 de instituții/)
  })
})

describe('headFacts', () => {
  it('names the figures the head’s sentence writes, in its words and order: the money, the institutions, the contracts', () => {
    const view = read({})
    const facts = headFacts(view)
    expect(facts[2]?.text).toBe('1 contract sau acord-cadru')
    expect(facts.map((fact) => fact.kind)).toEqual(['direct', 'buyers', 'contracts'])
    // Each is found in the sentence as written, in that order: the page puts its link on those words.
    const sentence = headSentence(view)
    let from = 0
    for (const fact of facts) {
      const at = sentence.indexOf(fact.text, from)
      expect(at).toBeGreaterThanOrEqual(0)
      from = at + fact.text.length
    }
  })

  it('has none for a firm that sold nothing, and the number of purchases when no money is published', () => {
    expect(headFacts(read({ direct: none }, supplierContracts({ count: 0 })))).toEqual([])
    expect(headFacts(read({ direct: { count: 3, valued: 0, value: null, clients: 2, clientsAtLeast: false } }, supplierContracts({ count: 0 })))).toEqual([{ kind: 'direct', text: '3 achiziții directe' }])
  })
})

describe('headLead', () => {
  it('says what the firm mostly sells and its largest direct client, each with its share of the money', () => {
    const lead = headLead(read({}), i18n)
    expect(lead?.text).toBe('Vinde direct mai ales drumuri, poduri și autostrăzi (38% din bani); cel mai mare client direct, Orasul Otopeni, a cumpărat 61%.')
    expect(lead?.facts).toEqual([
      { kind: 'category', text: 'drumuri, poduri și autostrăzi' },
      { kind: 'buyer', text: 'Orasul Otopeni' },
    ])
    expect(lead?.buyer).toBe('4364446')
  })

  it('names no client known only by a code, no category under a fifth of the money, and nothing without direct purchases', () => {
    // No name from the spine, none from an award either.
    const unnamed = headLead(read({ names: new Map() }, supplierContracts({ clients: [], buyers: 0 })), i18n)
    expect(unnamed?.text).toBe('Vinde direct mai ales drumuri, poduri și autostrăzi (38% din bani).')
    expect(unnamed?.buyer).toBeNull()
    const [roads] = supplierProfile().directCategories
    expect(headLead(read({ directCategories: [{ ...roads!, share: 0.1 }], names: new Map() }, supplierContracts({ clients: [], buyers: 0 })), i18n)).toBeNull()
    expect(headLead(read({ direct: none }), i18n)).toBeNull()
  })
})

describe('noRowsText', () => {
  it('never says no sale where rows are only unnamed, or the awards unread', () => {
    expect(noRowsText(read({}), 'clients')).toBe('Instituțiile care au cumpărat direct în 2025 nu sunt listate.')
    expect(noRowsText(read({ direct: none }), 'counties')).toBe('Județul instituțiilor nu este publicat pentru contractele citite.')
    expect(noRowsText(unread({ direct: none }, { status: 'failed' }), 'clients')).toBe('Nicio achiziție directă în 2025. Contractele câștigate printr-o procedură nu pot fi citite acum.')
    expect(noRowsText(read({ direct: none }, supplierContracts({ count: 0 })), 'clients')).toBe('Nicio vânzare în 2025.')
  })
})

describe('firstSaleText', () => {
  it('names the first year of sale only when every year before it was counted', () => {
    const covered = new Set([2018, 2019, 2020, 2021])
    expect(firstSaleText(2021, covered)).toBe('2021')
    expect(firstSaleText(2019, new Set([2021, 2022]))).toBe('2019 sau mai devreme')
    expect(firstSaleText(2018, covered)).toBe('2018 sau mai devreme')
  })
})

describe('the years without a count of contracts', () => {
  const said = (floor: string | null, counted: readonly number[]) => uncountedYearsText({ awardsFloor: floor, contractYearsCovered: new Set(counted) }, [2018, 2019, 2020, 2021])

  it('says a published year the page did not count as not counted here, never as not published', () => {
    expect(said('2018-01-01', [2020, 2021])).toBe('numărul contractelor nu e afișat aici')
    expect(said(null, [2021])).toBe('numărul contractelor nu e afișat aici')
  })

  it('says not published only before the first day published, and both where both are', () => {
    expect(said('2020-01-01', [2020, 2021])).toBe('contracte nepublicate')
    expect(said('2020-01-01', [2021])).toBe('contracte nepublicate sau al căror număr nu e afișat aici')
  })
})
