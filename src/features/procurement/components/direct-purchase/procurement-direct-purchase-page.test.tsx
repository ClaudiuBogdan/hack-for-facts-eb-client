import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { daRecord, directPurchase, dpContext } from '../../lib/direct-purchase.fixture'
import { NO_NAMES, type DirectPurchase, type DpContext } from '../../lib/direct-purchase-model'
import { mapReleasePurchase } from '../../lib/direct-purchase-release'
import { homeYear } from '../../lib/home-model'
import { REASONS, RELEASE_CASES, SERVED_TEXT, rawReleaseDetail, rawReleaseItem, servedItemText } from '../../lib/direct-purchase-release.fixture'
import type { RawDaPurchaseDetail } from '../../api/graphql/procurement-da-release-queries'
import type { SupplierOwnPage } from '../../lib/supplier-own-page'
import { ProcurementDirectPurchasePage } from './procurement-direct-purchase-page'

/**
 * The page's contract, as far as a unit test holds it: what the loader read is
 * in the HTML the server sends — the purchase first (how it ended, what, from
 * whom, for how much; the institution's words; the value beside its facts;
 * the lines; the steps and terms; the source) and the context after it, in
 * its own band — and each kind of record says what it is.
 */

/** The language of the page's address: Romanian unless a test says otherwise. */
const address = vi.hoisted(() => ({ locale: 'ro' }))
afterEach(() => {
  address.locale = 'ro'
})

vi.mock('@tanstack/react-router', () => ({
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: address.locale } }]),
  Link: ({ children, to, params, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: unknown }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return (
      <a href={href} data-search={JSON.stringify(search ?? {})} {...props}>
        {children}
      </a>
    )
  },
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
  useNavigate: () => () => Promise.resolve(),
}))

// The page's reads never land here: what it shows is what the loader seeded.
vi.mock('../../api/procurement-direct-purchase-api', () => ({
  fetchDirectPurchase: vi.fn(() => new Promise(() => undefined)),
  fetchDirectPurchaseContext: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('../../api/procurement-supplier-own-page', () => ({ fetchSupplierOwnPage: vi.fn(() => new Promise(() => undefined)) }))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/** The page's markup, tags and all: where its links go. */
function markup(purchase: DirectPurchase | null, context?: DpContext | null, supplierOwnPage?: SupplierOwnPage): string {
  const id = purchase?.id ?? 'missing'
  return renderToStaticMarkup(
    <QueryClientProvider client={createTestQueryClient()}>
      <ProcurementDirectPurchasePage id={id} initialData={{ id, purchase, context, supplierOwnPage }} />
    </QueryClientProvider>,
  )
}

function html(purchase: DirectPurchase | null, context?: DpContext | null, supplierOwnPage?: SupplierOwnPage): string {
  return markup(purchase, context, supplierOwnPage)
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    // Every white space, the no-break space between a figure and its unit included.
    .replace(/\s+/g, ' ')
}

describe('a catalogue purchase', () => {
  const page = html(directPurchase(), dpContext())

  it('opens on how it ended, what, from whom, for how much and when', () => {
    expect(page).toContain('Finalizată Aranjamente florale')
    expect(page).toContain('Banca Nationala a Romaniei a cumpărat direct de la Floraria Iris SRL , cu 98.448 lei fără TVA , pe 21 ianuarie 2026.')
  })

  it('then the purchase: the institution’s words, the value beside its facts and its two parties, the lines, the steps, the terms, the source', () => {
    const order = [
      'Ce s-a cumpărat',
      'Instituția a descris achiziția așa:',
      '„Diverse aranjamente florale”',
      'Valoarea, fără TVA',
      'Starea',
      'Ambele părți au acceptat.',
      'Coșul',
      '3 produse',
      'Categoria',
      'Aranjamente florale CPV 03121210',
      'Cumpărătorul',
      'Furnizorul',
      'Cel mai mare rând, Aranjament floral mic, face 48% din bani.',
      'Coroana funerara model I',
      'Total, fără TVA',
      'Cum s-a făcut',
      'Firma a acceptat condițiile',
      'Livrarea și plata',
      'Sursa: pagina achiziției pe e-licitatie.ro',
    ].map((text) => page.indexOf(text))
    expect(order.every((at) => at >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // The two parties, each under its label (their names are in the head's sentence too).
    expect(page.slice(page.indexOf('Cumpărătorul'), page.indexOf('Furnizorul'))).toContain('Banca Nationala a Romaniei')
    expect(page.slice(page.indexOf('Furnizorul'), page.indexOf('Cel mai mare rând'))).toContain('Floraria Iris SRL')
  })

  it('then, apart, the context: the other purchases between the two', () => {
    const context = page.indexOf('Context Alte achiziții între ele')
    expect(context).toBeGreaterThan(page.indexOf('Sursa:'))
    expect(page).toContain('Ce a mai cumpărat Banca Nationala a Romaniei de la Floraria Iris SRL , din 2018 încoace.')
    expect(page).toContain('Din 2018 încoace, au fost 17 achiziții directe între ele; prima, în 2023.')
    expect(page).toContain('În 2026 (până în mai), firma e al șaselea furnizor al instituției din 47, cu 5,6% din banii achizițiilor ei directe.')
    expect(page).toContain('Pentru firmă, instituția e al doilea client din 7: 27,9% din vânzările ei directe.')
    expect(page).toContain('Diferite aranjamente florale nefinalizată')
    // No count on the link: the list runs to the cutoff and leaves the cancelled out, so it may hold fewer than the 17.
    expect(page).toContain('Toate achizițiile dintre ele')
  })

  it('leaves out a part of the context it could not read — never a zero — and says so', () => {
    const partial = html(directPurchase(), dpContext({ years: null, buyer: null, seller: null, partial: true }))
    expect(partial).not.toContain('Din 2018 încoace')
    expect(partial).not.toContain('nicio achiziție')
    expect(partial).not.toContain('Între ele, pe ani, lei')
    expect(partial).not.toContain('firma e al șaselea furnizor')
    expect(partial).not.toContain('În 2026 (până în mai): ')
    expect(partial).toContain('O parte din aceste cifre nu s-a putut citi acum')
    // What was read stands: the records around this one.
    expect(partial).toContain('Diferite aranjamente florale nefinalizată')
  })

  it('names the other sources that publish the same purchase', () => {
    expect(html(directPurchase({}, {}, undefined, ['seap_da']), dpContext())).toContain('SEAP o publică și în raportul trimestrial al achizițiilor directe; Transparenta o numără o singură dată.')
  })
})

describe('the ways to its two parties, in the page’s language', () => {
  /** Every link to a party's page, once each, with the search it writes. */
  function partyLinks(page: string): readonly string[] {
    const holder = document.createElement('div')
    holder.innerHTML = page
    const links = [...holder.querySelectorAll('a')].map((link) => `${link.getAttribute('href')} ${link.getAttribute('data-search')}`)
    return [...new Set(links)].filter((link) => /^\/(?:procurement\/(?:suppliers|institutions)|companies|entities|ngos)\//u.test(link)).sort()
  }
  const purchase = (): DirectPurchase => {
    const read = directPurchase()
    return { ...read, authority: { ...read.authority, hasBudget: true } }
  }

  it('keeps an English reader in English on each of them, with the record’s year and nothing else', () => {
    address.locale = 'en'
    expect(partyLinks(markup(purchase(), dpContext(), 'company'))).toEqual([
      '/companies/9446547 {"lang":"en"}',
      '/entities/361684 {"lang":"en"}',
      '/procurement/institutions/361684 {"year":2026,"lang":"en"}',
      '/procurement/suppliers/9446547 {"year":2026,"lang":"en"}',
    ])
  })

  it('writes the bare addresses on a Romanian page', () => {
    expect(partyLinks(markup(purchase(), dpContext(), 'company'))).toEqual([
      '/companies/9446547 {}',
      '/entities/361684 {}',
      '/procurement/institutions/361684 {"year":2026}',
      '/procurement/suppliers/9446547 {"year":2026}',
    ])
  })

  it.each([
    ['company', '/companies/9446547'],
    ['institution', '/entities/9446547'],
    ['ngo', '/ngos/9446547'],
  ] as const)('leads to the supplier’s own page as %s in the page’s language', (kind, href) => {
    const own = () => partyLinks(markup(purchase(), dpContext(), kind)).filter((link) => link.startsWith(href))
    expect(own()).toEqual([`${href} {}`])
    address.locale = 'en'
    expect(own()).toEqual([`${href} {"lang":"en"}`])
  })

  /** Every link to another direct purchase: what it says, and the search it writes. */
  function purchaseLinks(page: string) {
    const holder = document.createElement('div')
    holder.innerHTML = page
    return [...holder.querySelectorAll('a[href^="/procurement/direct-acquisitions/"]')].map((link) => ({
      href: link.getAttribute('href'),
      search: link.getAttribute('data-search'),
      text: link.textContent ?? '',
    }))
  }

  it('leads to the other purchases between the two in the page’s language', () => {
    const addresses = () => purchaseLinks(markup(directPurchase(), dpContext())).map(({ href, search }) => `${href} ${search}`)
    expect(addresses()).toEqual(['/procurement/direct-acquisitions/9593263 {}', '/procurement/direct-acquisitions/9576816 {}'])
    address.locale = 'en'
    expect(addresses()).toEqual(['/procurement/direct-acquisitions/9593263 {"lang":"en"}', '/procurement/direct-acquisitions/9576816 {"lang":"en"}'])
  })

  it('and to a refused offer’s redo', () => {
    const refused = directPurchase(
      { id: 'r', status: 'cancelled', value: null, publicationDate: '2026-03-04', finalizationDate: '2026-03-05' },
      { supplierRejectionReason: 'pret incorect', supplierDecisionDate: '2026-03-05T07:49:31Z', caDecisionDate: null },
    )
    const context = dpContext({ others: [{ id: 'd', code: null, title: refused.title, value: 20000, date: '2026-03-05', done: true }] })
    const redo = () => purchaseLinks(markup(refused, context)).filter((link) => link.text.includes('Refăcută')).map(({ href, search }) => `${href} ${search}`)
    expect(redo()).toEqual(['/procurement/direct-acquisitions/d {}'])
    address.locale = 'en'
    expect(redo()).toEqual(['/procurement/direct-acquisitions/d {"lang":"en"}'])
  })

  it('links no withheld, masked or unlisted supplier in English either (D6)', () => {
    address.locale = 'en'
    for (const supplier of [
      { displayKind: 'natural_person', partyId: null, name: null, fiscalCode: null },
      { displayKind: 'person_masked', partyId: 'p-m', name: 'Ion P*** PFA', fiscalCode: '30111222' },
      { displayKind: 'code_only', partyId: null, name: null, fiscalCode: '30111223' },
    ]) {
      const links = partyLinks(markup(mapReleasePurchase(rawReleaseDetail({ supplier }), NO_NAMES), dpContext(), 'company'))
      expect(links.some((link) => link.startsWith('/procurement/institutions/361684 '))).toBe(true)
      expect(links.filter((link) => /suppliers|companies/u.test(link))).toEqual([])
    }
  })
})

describe('the other kinds of record', () => {
  it('a refused offer: struck, who refused and why, dated by its request, and its redo', () => {
    const refused = directPurchase(
      { id: 'r', status: 'cancelled', title: 'Servicii de contabilitate', valueRon: '25000.00', estimatedValueRon: '20000.00', value: null, finalizationDate: '2026-03-05', publicationDate: '2026-03-04' },
      { supplierRejectionReason: 'pret incorect', supplierDecisionDate: '2026-03-05T07:49:31Z', caDecisionDate: null },
    )
    const redo = { id: 'd', code: null, title: 'Servicii de contabilitate', value: 20000, date: '2026-03-05', done: true }
    const page = html(refused, dpContext({ others: [redo] }))
    expect(page).toContain('Refuzată de firmă Servicii de contabilitate')
    expect(page).toContain('a vrut să cumpere direct de la Floraria Iris SRL , cu 25.000 lei fără TVA , pe 4 martie 2026. Achiziția nu s-a făcut: firma a refuzat condițiile instituției („pret incorect”).')
    // Dated plainly: a count of days from the attempt's end would read as from its request.
    expect(page).toContain('Refăcută pe 5 martie 2026: aceeași achiziție, de la aceeași firmă, finalizată cu 20.000 lei.')
    expect(page).toContain('Oferta, fără TVA')
    expect(page).toContain('Data cererii 4 martie 2026 anulată pe 5 martie 2026')
    expect(page).toContain('Estimarea instituției 20.000 lei')
    expect(page).toContain('02 · 5 martie 2026 Firma a refuzat condițiile: „pret incorect” a doua zi')
  })

  it('a refused offer redone the day it was asked: „în aceeași zi"', () => {
    const refused = directPurchase(
      { id: 'r', status: 'cancelled', title: 'Servicii de contabilitate', value: null, publicationDate: '2026-03-05', finalizationDate: '2026-03-05' },
      { supplierRejectionReason: 'pret incorect', supplierDecisionDate: '2026-03-05T07:49:31Z', caDecisionDate: null },
    )
    const redo = { id: 'd', code: null, title: 'Servicii de contabilitate', value: 20000, date: '2026-03-05', done: true }
    expect(html(refused, dpContext({ others: [redo] }))).toContain('Refăcută în aceeași zi: aceeași achiziție, de la aceeași firmă, finalizată cu 20.000 lei.')
  })

  it('a cancelled purchase whose reasons are withheld: each side only answered, never „accepted"', () => {
    const page = html(directPurchase({ status: 'cancelled' }, { textRedacted: true }), dpContext())
    expect(page).toContain('Nefinalizată')
    expect(page).toContain('SEAP nu spune cine a oprit-o.')
    expect(page).toContain('Firma a răspuns')
    expect(page).toContain('Instituția a răspuns')
    expect(page).not.toContain('a acceptat')
  })

  it('a cancelled purchase with no lines read: its second date is its end', () => {
    const page = html(directPurchase({ status: 'cancelled' }, null), dpContext())
    expect(page).toContain('Publicată în SEAP pe 16 ianuarie 2026, anulată pe 21 ianuarie 2026.')
    expect(page).not.toContain('finalizată pe')
  })

  it('a catalogue purchase whose lines are not taken over yet: said, with the way to them', () => {
    const page = html(directPurchase({}, null), dpContext())
    expect(page).toContain('SEAP publică și lista de produse, pașii și condițiile acestei achiziții, dar Transparenta nu le-a preluat încă.')
    expect(page).toContain('Vezi-le pe pagina achiziției din SEAP')
    expect(page).not.toContain('Cum s-a făcut')
  })

  it('a quarterly-export row and an award notification: what SEAP publishes for them, and their file', () => {
    const row = html(directPurchase({ sourceSystem: 'seap_da', status: 'unknown', sourceUrl: 'https://data.gov.ro/x/achizitii-directe-t2-2025.xlsx' }, null))
    expect(row).toContain('Raportată în SEAP')
    expect(row).toContain('SEAP are această achiziție în raportul trimestrial al achizițiilor directe')
    expect(row).toContain('raportul SEAP al achizițiilor directe, T2 2025')
    const notice = html(directPurchase({ sourceSystem: 'seap_dan', status: 'unknown', sourceUrl: 'https://data.gov.ro/x/notificari-tiii-2025.xlsx' }, null))
    expect(notice).toContain('în afara catalogului electronic, și a notificat achiziția în SEAP')
    expect(notice).toContain('notificările de atribuire SEAP, T3 2025')
  })

  it('a party SEAP gave no CUI for: its name without the CUI written before it, and why there is no context', () => {
    const page = html(directPurchase({ authority: { cui: null, name: 'R 361684 Banca Nationala a Romaniei', displayName: 'R 361684 Banca Nationala a Romaniei' } }), null)
    expect(page).toContain('Banca Nationala a Romaniei a cumpărat direct')
    expect(page).toContain('SEAP nu dă codul fiscal al uneia dintre părți')
    // In the parties' column too: the name, and that SEAP gave no CUI.
    expect(page).toContain('fără CUI în SEAP')
  })

  it('a record with no date, and one from before 2018: each says why there is no context', () => {
    const undated = html(directPurchase({ sourceSystem: 'seap_da', status: 'unknown', publicationDate: null, finalizationDate: null }, null), null)
    expect(undated).toContain(', cu 98.448 lei fără TVA , la o dată nepublicată.')
    expect(undated).toContain('SEAP nu publică data acestei achiziții')
    expect(undated).not.toContain('codul fiscal')
    const legacy = html(directPurchase({ sourceSystem: 'seap_da', status: 'unknown', publicationDate: '2017-04-03', finalizationDate: '2017-04-05' }, null), null)
    expect(legacy).toContain('Achiziția e dinainte de 2018')
  })

  it('a report row from before 2019: started, its end unknown — never bought, never finalised', () => {
    const legacy = html(directPurchase({ sourceSystem: 'seap_da', status: 'unknown', publicationDate: '2016-12-31', finalizationDate: '2017-01-01' }, null), null)
    expect(legacy).toContain('Banca Nationala a Romaniei a pornit o achiziție directă de la Floraria Iris SRL , cu 98.448 lei fără TVA , pe 31 decembrie 2016. SEAP nu spune cum s-a încheiat.')
    expect(legacy).toContain('Stare necunoscută')
    expect(legacy).toContain('Ce s-a cerut')
    expect(legacy).toContain('Publicată în SEAP pe 31 decembrie 2016; SEAP îi dă și data de 1 ianuarie 2017.')
    expect(legacy).not.toContain('a cumpărat direct')
    expect(legacy).not.toContain('Ce s-a cumpărat')
    expect(legacy).not.toContain('finalizată pe')
    // Its facts date it by its publication too: the other date is not a later step.
    expect(legacy).toContain('Data 31 decembrie 2016 Coșul')
    expect(legacy).not.toContain('pornită pe')
  })

  it('a record SEAP does not have', () => {
    expect(html(null)).toContain('Achiziția nu a fost găsită')
  })

  it('an unchecked value is said, never shown as the value', () => {
    const page = html(directPurchase({ value: { ...daRecord().value!, valueAccepted: false, valueRonComparable: null } }))
    expect(page).toContain('SEAP publică 98.448 lei, dar valoarea nu a trecut verificările platformei.')
    expect(page).toContain('cu o valoare neverificată')
  })
})

describe('direct acquisitions release 1', () => {
  const release = (detail: RawDaPurchaseDetail) => html(mapReleasePurchase(detail, NO_NAMES), null)

  it('counted as reported: the value, in totals, and the counted value’s basis', () => {
    const page = release(RELEASE_CASES.countedAsReported())
    expect(page).toContain('a cumpărat direct de la Floraria Iris SRL , cu 12.500 lei fără TVA , pe 2 iunie 2025.')
    expect(page).toContain('Valoarea, fără TVA 12.500 lei Intră în totaluri.')
    expect(page).toContain('Valoarea numărată e fără TVA.')
    expect(page).toContain('Date publicate de Transparenta pe 18 noiembrie 2026.')
    // Decision times carry microseconds; the steps date them by day.
    expect(page).toContain('02 · 1 iunie 2025 Firma a acceptat condițiile')
    expect(page).toContain('CUI 14837428')
  })

  it('corrected: the corrected value, both values, the rule’s sentence; the lines and their total as reported', () => {
    const page = release(RELEASE_CASES.corrected())
    expect(page).toContain('cu 3.150 lei fără TVA')
    expect(page).toContain('Valoarea corectată, fără TVA 3.150 lei Intră în totaluri cu valoarea corectată.')
    expect(page).toContain('SEAP raportează 3.150.000; numărăm 3.150 lei.')
    expect(page).toContain('Folosim cantitatea declarată a achiziției când totalul raportat a fost calculat cu unitatea sau scara greșită.')
    expect(page).toContain('Totalul raportat în SEAP 3.150.000 lei')
    expect(page).not.toContain('Total, fără TVA')
  })

  it('excluded after review: the reported value, out of totals, the reason and the rule', () => {
    const page = release(RELEASE_CASES.excludedApproximate())
    expect(page).toContain('cu o valoare raportată de 1.680.000 ,')
    expect(page).toContain('Valoarea raportată în SEAP 1.680.000 Nu intră în totaluri. Exclusă după verificare: vezi regula. Moneda și TVA-ul acestei valori nu sunt confirmate.')
    // Out of totals, no figure claims lei: its currency is unconfirmed.
    expect(page).not.toMatch(/1\.680\.000 lei|12\.500 lei/u)
    expect(page).toContain('Lăsăm achiziția în afara totalurilor când valoarea raportată nu e de încredere')
    expect(page).not.toContain('Valoarea, fără TVA')
  })

  it('an open review case shows its current state, with no review label', () => {
    const page = release(RELEASE_CASES.openCaseKept())
    // The value block says only that it counts: no review label beside it.
    expect(page).toContain('Valoarea, fără TVA 188.800.000 lei Intră în totaluri. Starea')
    expect(page).not.toMatch(/în curs de verificare|sub verificare|în revizuire/u)
  })

  it('refused: struck as an offer, not counted, who refused not claimed', () => {
    const page = release(RELEASE_CASES.refused())
    expect(page).toContain('Refuzată Aranjamente florale')
    expect(page).toContain('Achiziția nu s-a făcut: una dintre părți a refuzat-o.')
    expect(page).toContain('Oferta raportată în SEAP 40.000 Nu intră în totaluri. Respinsă sau expirată: achiziția nu s-a realizat.')
    expect(page).not.toContain('Refuzată de firmă')
    expect(page).not.toContain('Refuzată de instituție')
  })

  it('before 2025: served, not counted, why', () => {
    // The API's sentence, as served: the page keeps no copy of it.
    expect(release(RELEASE_CASES.before2025())).toContain(REASONS.value_not_qualified.labelRo)
  })

  it('removed from the portal is said once, by its reason; off its day list alone is not labelled', () => {
    const removed = release(RELEASE_CASES.noLongerListed())
    expect(removed.split('Achiziția nu mai apare în nicio listă a portalului.')).toHaveLength(2)
    expect(removed).not.toContain('Intră în totaluri.')
    expect(removed).not.toContain('Portalul nu mai listează')
    const offList = release(RELEASE_CASES.offItsDayList())
    expect(offList).toContain('Intră în totaluri.')
    expect(offList).not.toContain('Achiziția nu mai apare')
    expect(offList).not.toContain('Portalul nu mai listează')
  })

  it('a symbolic price', () => {
    expect(release(RELEASE_CASES.symbolicPrice())).toContain('Valoare simbolică: o numărăm, dar o semnalăm.')
  })

  it('the lines are never summed into shares of the basket', () => {
    const page = release(rawReleaseDetail({}, [rawReleaseItem(), rawReleaseItem({ itemIndex: 1, name: 'Coroana', reportedLineValue: '100.00' })]))
    expect(page).not.toContain('din bani')
  })

  it('what the release does not serve is not shown', () => {
    const page = release(RELEASE_CASES.countedAsReported())
    expect(page).not.toContain('Estimarea instituției')
    expect(page).not.toContain('Livrarea și plata')
  })

  it('a release page between two named parties has its context, read as it is read for any page', () => {
    const page = html(mapReleasePurchase(RELEASE_CASES.countedAsReported(), NO_NAMES), dpContext())
    expect(page).toContain('Context Alte achiziții între ele')
    expect(page).toContain('Din 2018 încoace, au fost 17 achiziții directe între ele')
  })
})

describe('direct acquisitions release 1, switched off', () => {
  const page = (initialData: { readonly id: string; readonly releaseOff?: true }) =>
    renderToStaticMarkup(
      <QueryClientProvider client={createTestQueryClient()}>
        <ProcurementDirectPurchasePage id={initialData.id} initialData={initialData} />
      </QueryClientProvider>,
    ).replace(/<[^>]+>/g, ' ')

  it('a release id the server rendered while the release is off says the purchase is not available yet — not „not found", not a failed read', () => {
    const text = page({ id: 'a'.repeat(64), releaseOff: true })
    expect(text).toContain('Achiziția nu este disponibilă încă')
    expect(text).not.toContain('nu a fost găsită')
    expect(text).not.toContain('Încearcă din nou')
  })

  it('without that state, the same id is still being read', () => {
    expect(page({ id: 'a'.repeat(64) })).not.toContain('Achiziția nu este disponibilă încă')
  })
})

describe('direct acquisitions release 1 — free text', () => {
  it('withheld: the category as the title, the text said to wait for its review, the lines unnamed', () => {
    const page = html(mapReleasePurchase(RELEASE_CASES.countedAsReported(), NO_NAMES), null)
    expect(page).toContain('Finalizată Aranjamente florale')
    expect(page).toContain('Textul scris de instituție (titlul, descrierea și denumirile sau unitățile produselor) nu e afișat încă: așteaptă verificarea datelor personale.')
    expect(page).toContain('Produs (denumire neafișată)')
    expect(page).not.toContain('Instituția a descris achiziția așa:')
  })

  it('served after review: the institution’s words and the lines’ names', () => {
    const page = html(mapReleasePurchase(rawReleaseDetail(SERVED_TEXT, [rawReleaseItem(servedItemText('Aranjament floral mic'))]), NO_NAMES), null)
    expect(page).toContain('Aranjamente florale pentru eveniment')
    expect(page).toContain('Instituția a descris achiziția așa: „Diverse aranjamente florale”')
    expect(page).toContain('Aranjament floral mic')
    expect(page).not.toContain('nu e afișat încă')
  })
})

describe('direct acquisitions release 1 — D6', () => {
  it('a natural person: said as one, never named, no code, no link, no context', () => {
    const page = html(mapReleasePurchase(RELEASE_CASES.naturalPerson(), NO_NAMES), null)
    expect(page).toContain('a cumpărat direct de la Persoană fizică , cu 900 lei fără TVA')
    expect(page).toContain('Furnizorul Persoană fizică')
    expect(page).toContain('Furnizorul este o persoană fizică: Transparenta nu îi arată numele și nu îi adună achizițiile.')
    expect(page).not.toContain('fără CUI în SEAP')
    expect(page).not.toContain('Floraria')
    // On the markup, where a link would be.
    const tags = markup(mapReleasePurchase(RELEASE_CASES.naturalPerson(), NO_NAMES), null)
    expect(tags).not.toContain('/procurement/suppliers/')
    expect(tags).not.toContain('/companies/')
  })

  it('a name or code served beside the natural-person kind never reaches the page, nor does a label read for the code', () => {
    const detail = rawReleaseDetail({ supplier: { displayKind: 'natural_person', partyId: 'x', name: 'Ion Popescu', fiscalCode: '1234567890123' } })
    const page = html(mapReleasePurchase(detail, { ...NO_NAMES, labels: new Map([['1234567890123', 'POPESCU ION PFA']]) }), null)
    expect(page).not.toMatch(/Popescu|POPESCU|1234567890123/u)
    expect(page).toContain('Persoană fizică')
  })

  it('no supplier at all', () => {
    const page = html(mapReleasePurchase(rawReleaseDetail({ supplier: null }), NO_NAMES), null)
    expect(page).toContain('Furnizor neindicat în SEAP')
    expect(page).toContain('SEAP nu indică furnizorul acestei achiziții')
  })
})

describe('direct acquisitions release 1 — suppliers shown masked or by code (root, 24 November 2026; PROC-KR9T)', () => {
  const supplierHrefs = (page: string) => [...page.matchAll(/href="(\/(?:procurement\/suppliers|companies|entities|ngos)\/[^"]*)"/gu)].map((match) => match[1])

  it('a company with a party id: its name links to its procurement page and its company page, and its history is read', () => {
    const purchase = mapReleasePurchase(RELEASE_CASES.countedAsReported(), NO_NAMES)
    const page = markup(purchase, dpContext(), 'company')
    expect(supplierHrefs(page)).toEqual(expect.arrayContaining(['/procurement/suppliers/14837428', '/companies/14837428']))
    expect(html(purchase, dpContext())).toContain('Din 2018 încoace, au fost 17 achiziții directe între ele')
  })

  /** The supplier's block in the context band: its heading, its text and where its links go. */
  const supplierBlock = (supplierOwnPage?: SupplierOwnPage) => {
    const page = markup(mapReleasePurchase(RELEASE_CASES.countedAsReported(), NO_NAMES), dpContext(), supplierOwnPage)
    const block = page.slice(page.lastIndexOf('<div class="border-t pt-4">'))
    return { hrefs: supplierHrefs(block), text: block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }
  }

  it.each([
    ['company', 'Firma', '/companies/14837428', 'Firma'],
    ['institution', 'Furnizorul', '/entities/14837428', 'Instituția'],
    ['ngo', 'Furnizorul', '/ngos/14837428', 'Organizația'],
  ] as const)('a supplier the site has a page about as %s: headed „%s", linked to %s as „%s"', (kind, heading, href, label) => {
    const { hrefs, text } = supplierBlock(kind)
    expect(text.startsWith(`${heading} `)).toBe(true)
    expect(hrefs).toEqual(['/procurement/suppliers/14837428', '/procurement/suppliers/14837428', href])
    expect(text.endsWith(`Vânzările firmei ${label}`)).toBe(true)
  })

  it.each([
    ['none of these', 'none' as const],
    ['not read yet, or its read failed', undefined],
  ])('a supplier with no page of its own (%s): its sales are its only link', (_case, supplierOwnPage) => {
    const { hrefs, text } = supplierBlock(supplierOwnPage)
    expect(text.startsWith('Furnizorul ')).toBe(true)
    expect(hrefs).toEqual(['/procurement/suppliers/14837428', '/procurement/suppliers/14837428'])
    expect(text.endsWith('Vânzările firmei')).toBe(true)
  })

  it('a masked person and a code alone, with a party id: said with the code, never linked; their history with the buyer is read', () => {
    for (const supplier of [
      { displayKind: 'person_masked', partyId: 'p-m', name: 'Ion P*** PFA', fiscalCode: '30111222' },
      { displayKind: 'code_only', partyId: 'p-c', name: null, fiscalCode: '30111223' },
    ]) {
      const purchase = mapReleasePurchase(rawReleaseDetail({ supplier }), NO_NAMES)
      // Even a page found for the code is not linked.
      const page = markup(purchase, dpContext(), 'company')
      const text = html(purchase, dpContext(), 'company')
      expect(text).toContain(supplier.name ?? 'Nume nepublicat')
      expect(text).toContain(`CUI ${supplier.fiscalCode}`)
      expect(supplierHrefs(page)).toEqual([])
      expect(text).not.toContain('Vânzările firmei')
      expect(text).toContain('Ce a mai cumpărat')
      expect(text).toContain('Din 2018 încoace, au fost 17 achiziții directe între ele')
    }
  })

  it('one listed by its code with no party id: said with the code, never linked, and no history between the two is read or claimed', () => {
    for (const supplier of [
      { displayKind: 'person_masked', partyId: null, name: 'Ion P*** PFA', fiscalCode: '30111222' },
      { displayKind: 'code_only', partyId: null, name: null, fiscalCode: '30111223' },
    ]) {
      const purchase = mapReleasePurchase(rawReleaseDetail({ supplier }), NO_NAMES)
      // Even a context handed to the page is not shown: there is none to read for it.
      const page = markup(purchase, dpContext(), 'company')
      const text = html(purchase, dpContext(), 'company')
      expect(text).toContain(supplier.name ?? 'Nume nepublicat')
      expect(text).toContain(`CUI ${supplier.fiscalCode}`)
      expect(supplierHrefs(page)).toEqual([])
      expect(text).toContain('Transparenta nu adună achizițiile acestui furnizor, așa că achiziția nu are cu ce să fie comparată.')
      expect(text).not.toContain('Ce a mai cumpărat')
      expect(text).not.toContain('achiziții directe între ele')
      expect(text).not.toContain('nicio achiziție')
    }
  })
})

describe('a legacy record, D6 and withheld free text (flag on)', () => {
  it('a supplier not served as a company is a natural person: never named, no code, no link, no context', () => {
    const purchase = directPurchase({ supplier: { cui: null, name: null, displayName: null, displayKind: 'natural_person' } })
    const page = html(purchase, null)
    expect(page).toContain('a cumpărat direct de la Persoană fizică')
    expect(page).toContain('Furnizorul este o persoană fizică')
    expect(page).not.toMatch(/Floraria|FLORARIA|9446547/u)
    expect(markup(purchase, null)).not.toContain('/procurement/suppliers/')
  })

  it('a supplier with a name but no company kind is withheld too', () => {
    const page = html(directPurchase({ supplier: { cui: '9446547', name: 'FLORARIA IRIS', displayName: 'FLORARIA IRIS', displayKind: null } }), null)
    expect(page).not.toMatch(/Floraria|FLORARIA|9446547/u)
  })

  it('a withheld title: the CPV label names the purchase, and the page says the text waits for its review', () => {
    const page = html(directPurchase({ title: null, titleWithheld: 'privacy', cpvLabel: 'Aranjamente florale' }), null)
    expect(page).toContain('Finalizată Aranjamente florale')
    expect(page).toContain('nu e afișat încă: așteaptă verificarea datelor personale')
  })
})

describe('withheld free text, field by field', () => {
  it('a public title with a withheld description: the title stands, only the description is said to wait', () => {
    const page = html(mapReleasePurchase(rawReleaseDetail({ title: 'Aranjamente pentru gală', titleWithheld: null, description: null, descriptionWithheld: 'privacy' }, [rawReleaseItem(servedItemText('Coroană'))]), NO_NAMES), null)
    expect(page).toContain('Finalizată Aranjamente pentru gală')
    expect(page).toContain('Textul scris de instituție (descrierea) nu e afișat încă')
    expect(page).not.toContain('Titlul de mai sus e categoria achiziției')
    expect(page).toContain('Coroană')
  })

  it('a withheld title with a public description: the category heads it, and the description is quoted', () => {
    const page = html(mapReleasePurchase(rawReleaseDetail({ description: 'Coroane și aranjamente', descriptionWithheld: null }, [rawReleaseItem(servedItemText('Coroană'))]), NO_NAMES), null)
    expect(page).toContain('Textul scris de instituție (titlul) nu e afișat încă')
    expect(page).toContain('Titlul de mai sus e categoria achiziției.')
    expect(page).toContain('Instituția a descris achiziția așa: „Coroane și aranjamente”')
  })
})

describe('a purchase dated after the year in progress', () => {
  const part = homeYear() + 1
  const next = part + 1
  const last = { year: next, through: `${next}-01` }
  const years = [
    { year: part, count: 1, value: 62708 },
    { year: next, count: 1, value: 98448 },
  ]
  const context = dpContext({ ...last, last, years })
  const purchase = directPurchase({ publicationDate: `${next}-01-14`, finalizationDate: `${next}-01-15` })

  it('leaves the year before it one not whole, drawn and said', () => {
    expect(html(purchase, context)).toContain(`${part} (până în decembrie): 1 achiziție, 62.708 lei`)
    expect(markup(purchase, context).match(/outline-dashed/gu)).toHaveLength(2)
  })
})
