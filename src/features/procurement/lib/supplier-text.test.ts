import { i18n } from '@lingui/core'
import { describe, expect, it, vi } from 'vitest'
import type { SupplierAwardsState, SupplierProfile } from './supplier-model'
import type { ContractPicture } from './supplier-awards-model'
import { clientsLede, contractsStateText, headSentence, howLede, partnersLede, steadyLede, whatLede, whereLede } from './supplier-text'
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
    expect(headSentence(read({}))).toBe(`În 2025 a vândut direct de 4,8${NBSP}mil.${NBSP}lei, fără TVA, la 5 instituții și a câștigat 1 contract.`)
  })

  it('counts the awards won with others, when every award was read', () => {
    const profile = read({ period: yearPeriod(2024), direct: none }, consortiumContracts())
    expect(headSentence(profile)).toBe('În 2024 a câștigat 16 contracte, 14 în asociere.')
    // Past the awards read the rest cannot be told apart.
    expect(headSentence(read({ period: yearPeriod(2024), direct: none }, { ...consortiumContracts(), count: 400, scanned: 100, complete: false }))).toBe('În 2024 a câștigat 400 de contracte.')
  })

  it('says when every award was won with others, or one', () => {
    expect(headSentence(read({ period: yearPeriod(2024), direct: none }, { ...consortiumContracts(), together: 16 }))).toBe('În 2024 a câștigat 16 contracte, toate în asociere.')
    expect(headSentence(read({ period: yearPeriod(2024), direct: none }, { ...consortiumContracts(), together: 1 }))).toBe('În 2024 a câștigat 16 contracte, unul în asociere.')
  })

  it('says a period partly before the floor with none of its published awards, never that the firm sold nothing', () => {
    const clipped = supplierViewOf({ direct: none }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { clipped: true }) })
    expect(headSentence(clipped)).toBe('Nicio achiziție directă în 2025 și niciun contract atribuit publicat; contractele se numără de la 1 ianuarie 2021.')
  })

  it('says a year with no sale, and a firm that never sold since 2019', () => {
    expect(headSentence(read({ direct: none }, supplierContracts({ count: 0 })))).toBe('Nu a vândut nimic instituțiilor publice prin SEAP în 2025.')
    // Every year since 2019 counted, none with an award: only then never a supplier.
    const whole = Array.from({ length: 7 }, (_, index) => ({ year: 2019 + index, value: null, count: 0 }))
    expect(headSentence(supplierViewOf({ direct: none, directYears: [] }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { years: whole }) }))).toBe(
      'Nu apare ca furnizor în achizițiile publice (SEAP) din 2019 încoace.',
    )
    // Awards counted from 2021 only (the floor): nothing is said of the years before.
    const fromFloor = whole.filter((point) => point.year >= 2021)
    expect(headSentence(supplierViewOf({ direct: none, directYears: [] }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { years: fromFloor }) }))).toBe(
      'Nu apare în achizițiile directe (SEAP) din 2019 încoace, nici în contractele atribuite numărate din 2021.',
    )
    // A period with an award outside the years counted is never one without records.
    expect(headSentence(supplierViewOf({ direct: none, directYears: [] }, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 2 }), { years: [] }) }))).toBe('În 2025 a câștigat 2 contracte.')
  })

  it('says contract awards not read as they stand, beside the direct purchases', () => {
    expect(headSentence(unread({}, { status: 'pending' }))).toBe(
      `În 2025 a vândut direct de 4,8${NBSP}mil.${NBSP}lei, fără TVA, la 5 instituții. Contractele câștigate printr-o procedură se încarcă.`,
    )
    // A firm with no direct purchase in the year (a firm seen only in awards, PROC-KPZ4) is never called one that sold nothing.
    expect(headSentence(unread({ direct: none }, { status: 'missing' }))).toBe('Nicio achiziție directă în 2025. Pentru acest cod fiscal nu sunt listate contracte atribuite printr-o procedură.')
    expect(headSentence(unread({ direct: none, directYears: [] }, { status: 'failed' }))).toBe(
      'Nu apare în achizițiile directe (SEAP) din 2019 încoace. Contractele câștigate printr-o procedură nu pot fi citite acum.',
    )
  })
})

describe('clientsLede', () => {
  it('states the largest clients’ share and the firm’s weight for the institution it mattered most to', () => {
    expect(clientsLede(read({}))).toBe(
      'Orasul Otopeni a cumpărat 61% din valoarea vânzărilor directe ale firmei din 2025; primele trei instituții, 89%. Pentru Gradinita Nr 1 Otopeni, firma a fost cel mai mare furnizor direct: 29% din achizițiile ei directe.',
    )
  })

  it('reads a firm that sells only through contracts by its awards', () => {
    const profile = read({ direct: none, directClients: { rankedBy: 'value', rows: [] }, weights: new Map() }, consortiumContracts())
    expect(clientsLede(profile)).toBe('Compania Regională de Apă Bacău SA i-a atribuit 11 contracte în 2025, cele mai multe.')
  })

  it('says a ranking of the largest awards as such', () => {
    const profile = read({ direct: none, directClients: { rankedBy: 'value', rows: [] }, weights: new Map() }, { ...consortiumContracts(), count: 400, scanned: 100, complete: false })
    expect(clientsLede(profile)).toBe('Dintre cele mai mari 100 de contracte din 2025, Compania Regională de Apă Bacău SA i-a atribuit 11 contracte.')
  })

  it('says „all" of one client only when its awards are every award of the period', () => {
    const one = { ...consortiumContracts(), count: 3, scanned: 3, clients: [{ code: '2665900', label: 'Compania Regională de Apă Bacău SA', authority: true, count: 2, share: 2 / 3 }] }
    const profile = read({ direct: none, directClients: { rankedBy: 'value', rows: [] }, weights: new Map() }, one)
    expect(clientsLede(profile)).toBe('Compania Regională de Apă Bacău SA i-a atribuit 2 contracte în 2025.')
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

describe('whatLede', () => {
  it('names what the firm sells most, and says when it sells more than that', () => {
    expect(whatLede(supplierProfile().directCategories, 'direct', '2025', i18n)).toBe('Categoria cu cei mai mulți bani din 2025 e drumuri, poduri și autostrăzi (38%); firma vinde și altceva.')
  })

  it('names no money leader for contract awards counted without money', () => {
    expect(whatLede(consortiumContracts().categories, 'contract', '2024', i18n)).toBeNull()
  })

  it('names no leader when „Altele" or the records with no CPV code hold more', () => {
    const [roads] = supplierProfile().directCategories
    const other = { category: { key: 'altele', label: { id: 'Altele', message: 'Altele' }, prefixes: [] }, value: 900, count: 9, share: 0.9 }
    expect(whatLede([{ ...roads!, share: 0.1, value: 100 }, other as never], 'direct', '2025', i18n)).toBeNull()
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

describe('howLede', () => {
  it('says contract awards not read as they stand, never that the firm sold only directly', () => {
    expect(howLede(unread({}, { status: 'off' }))).toBe('În 2025, 11 achiziții directe, adică vânzări fără licitație. Contractele câștigate printr-o procedură nu pot fi citite acum.')
    expect(howLede(unread({ direct: none }, { status: 'off' }))).toBe('Contractele câștigate printr-o procedură nu pot fi citite acum.')
  })

  it('never says „only direct" for a period the floor cuts (Sol review, step 1)', () => {
    const clipped = supplierViewOf({}, { status: 'ready', awards: supplierAwards(supplierContracts({ count: 0 }), { clipped: true }) })
    expect(howLede(clipped)).toBe('În 2025, 11 achiziții directe, adică vânzări fără licitație. Contractele se numără de la 1 ianuarie 2021; cele de dinainte nu sunt încă publicate.')
  })

  it('names both routes in plain words', () => {
    expect(howLede(read({}))).toBe('În 2025, 11 achiziții directe, adică vânzări fără licitație, și 1 contract câștigat printr-o procedură: licitație, negociere sau alta.')
    expect(howLede(read({}, supplierContracts({ count: 0 })))).toBe(
      'În 2025 a vândut doar prin achiziții directe: instituția alege firma fără licitație, pentru sume sub pragurile legii.',
    )
    expect(howLede(read({ direct: none }, consortiumContracts()))).toBe('În 2025 n-a vândut nimic prin achiziții directe; a câștigat 16 contracte printr-o procedură.')
  })
})

describe('partnersLede', () => {
  it('counts the awards won in a consortium and names the partner seen most', () => {
    expect(partnersLede(read({ period: yearPeriod(2024) }, consortiumContracts()))).toBe(
      '14 din cele 16 contracte din 2024 au fost câștigate împreună cu alți câștigători, în asociere. Cel mai des, cu Dexamart: 6 contracte.',
    )
    expect(partnersLede(read({}))).toBeNull()
  })

  it('says the read covered only the largest awards', () => {
    const profile = read({ period: yearPeriod(2024) }, { ...consortiumContracts(), count: 400, scanned: 100, complete: false })
    expect(partnersLede(profile)).toContain('Dintre cele mai mari 100 de contracte din 2024, 14 au fost câștigate împreună cu alți câștigători')
  })

  it('says one award in the singular', () => {
    const one = (overrides: Partial<ContractPicture>) => partnersLede(read({ period: yearPeriod(2025) }, { ...consortiumContracts(), together: 1, ...overrides }))
    expect(one({ count: 137, scanned: 100, complete: false })).toContain('Dintre cele mai mari 100 de contracte din 2025, unul a fost câștigat împreună cu alți câștigători, în asociere.')
    expect(one({})).toContain('Unul din cele 16 contracte din 2025 a fost câștigat împreună cu alți câștigători, în asociere.')
    expect(one({ count: 1, scanned: 1 })).toContain('Singurul contract din 2025 a fost câștigat împreună cu alți câștigători, în asociere.')
  })
})

describe('the last twelve months', () => {
  it('says them with their months in the head, and a floor of institutions as one', () => {
    const profile = read({ period: recentPeriod('2026-05'), direct: { count: 1_496, valued: 1_496, value: 55_700_000, clients: 100, clientsAtLeast: true } })
    expect(headSentence(profile)).toMatch(/^În ultimele 12 luni \(iunie 2025 – mai 2026\) a vândut direct de 55,7\smil\.\slei, fără TVA, la peste 100 de instituții/)
    expect(howLede(profile)).toMatch(/^În ultimele 12 luni, 1\.496 de achiziții directe/)
  })
})
