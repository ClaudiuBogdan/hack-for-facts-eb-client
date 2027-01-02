import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { createTestQueryClient } from '@/test/test-utils'
import type { RawCaWinner } from '../../api/graphql/procurement-contract-award-queries'
import { mapContractAward } from '../../lib/contract-award-model'
import { rawAward, RECORD_ID } from '../../lib/contract-award.fixture'
import { SEAP_WHOLE_YEAR } from '../../lib/direct-years'
import { ProcurementContractAwardPage, type ProcurementContractAwardInitialData } from './procurement-contract-award-page'

const navigate = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const language = vi.hoisted(() => ({ locale: 'ro' }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    ...props
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly params?: Record<string, string>
    readonly search?: unknown
  }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return (
      <a href={href} data-search={JSON.stringify(search ?? {})} {...props}>
        {children}
      </a>
    )
  },
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: language }]),
  useNavigate: () => navigate,
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
}))

const read = vi.hoisted(() => vi.fn())
vi.mock('../../api/procurement-contract-award-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/procurement-contract-award-api')>()),
  fetchContractAward: (...args: unknown[]) => read(...args),
}))
const around = vi.hoisted(() => ({ year: vi.fn(), category: vi.fn(), pairs: vi.fn() }))
vi.mock('../../api/procurement-award-context-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/procurement-award-context-api')>()),
  fetchAwardYear: (...args: unknown[]) => around.year(...args),
  fetchCategoryPlace: (...args: unknown[]) => around.category(...args),
  fetchAwardPairs: (...args: unknown[]) => around.pairs(...args),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const { CaRecordsOffError } = await import('../../api/procurement-contract-award-api')

function page(initialData?: ProcurementContractAwardInitialData, id = RECORD_ID) {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <TooltipProvider>
        <ProcurementContractAwardPage id={id} initialData={initialData} />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

const found = (raw = rawAward()) => ({ kind: 'found' as const, award: mapContractAward(raw.award), reanchored: false })

/** What a reader reads: the markup's text alone, its spaces made one. */
const textOf = (html: string) => (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\s+/gu, ' ')

const mark = (id: string, amount: number, title: string) => ({ id, day: '2024-03-08', amount, title })
const YEAR = {
  year: { year: 2024, total: 2, marks: [mark('e_licitatie:ca:1:1', 9_000_000, 'Pod peste râu'), mark(RECORD_ID, 1_250_000.5, 'Reabilitare')], rank: 2 },
  offers: null,
}

/** One contract award from procurement v3 (PROC-KB0Z step 1), as the server renders it and the browser reads it. */
describe('ProcurementContractAwardPage', () => {
  beforeEach(() => {
    language.locale = 'ro'
    navigate.mockClear()
    for (const mock of [read, ...Object.values(around)]) mock.mockReset().mockImplementation(() => new Promise(() => undefined))
  })
  afterEach(cleanup)

  it('says beside a buyer’s name taken from SEAP that it is, and beside no other (owner, 25 December 2026)', () => {
    const raw = rawAward()
    const withSource = (nameSource: string | null) => ({
      ...raw,
      award: { ...raw.award, record: { ...raw.award.record, buyer: { fiscalCode: '24822890', displayKind: 'authority', name: 'ASOCIATIA ECONEAMT', nameSource } } },
    })
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found(withSource('portal')) }))).toContain('Nume preluat din SEAP')
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found(withSource('registry')) }))).not.toContain('Nume preluat din SEAP')
  })

  it('server-renders the award: its amount as awarded, the buyer’s page, the winner’s, the lot’s estimate as an estimate, the notice', () => {
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found() }))
    expect(html).toContain('Reabilitare școala gimnazială nr. 2')
    expect(textOf(html)).toContain('Orașul Otopeni a atribuit contractul către Construct Test SRL, pentru 1,3 mil. lei, pe 8 martie 2024.')
    expect(html).toContain('Valoarea atribuită')
    expect(html).toContain('1.250.000,50')
    expect(html).toContain('SEAP nu spune dacă include TVA')
    expect(html).toContain('href="/procurement/institutions/4364446"')
    expect(html).toContain('href="/procurement/suppliers/14837428"')
    expect(html).toContain('estimat 1.300.000')
    expect(html).toContain('href="https://www.e-licitatie.ro/pub/notices/contract-award-notices/view/100234"')
  })

  it('says how many offers the contract had, what the number does not say, and nothing when it is not known', () => {
    const one = 'O singură ofertă nu arată de ce nu au fost mai multe.'
    const callOff = 'La contractele subsecvente, SEAP repetă adesea numărul de la acordul-cadru.'
    const offers = (offersReceived: number | null, offersReceivedNote: string | null = null) => {
      const { container, unmount } = render(page({ id: RECORD_ID, read: found(rawAward({ record: { offersReceived, offersReceivedNote } })) }))
      const term = [...container.querySelectorAll('#alegerea dt')].find((item) => item.textContent === 'Oferte primite')
      const said = term?.nextElementSibling?.textContent ?? null
      unmount()
      return said
    }
    expect(offers(4)).toBe('4 oferte')
    expect(offers(1)).toBe(`1 ofertă${one}`)
    expect(offers(52, 'often_framework_number')).toBe(`52 de oferte${callOff}`)
    // A call-off with one offer: its own hint alone.
    expect(offers(1, 'often_framework_number')).toBe(`1 ofertă${callOff}`)
    expect(offers(null)).toBeNull()
    // No number: no band about the choice, and no way to it in the menu.
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward({ record: { offersReceived: null } })) }))).not.toContain('#alegerea')
  })

  it('says that the number of offers is for all the lots when there are more, except where it is the framework’s', () => {
    const lots = [1, 2].map((lotOrder) => ({ ...rawAward().award.lots[0]!, lotOrder }))
    const said = (record: NonNullable<Parameters<typeof rawAward>[0]>['record']) => textOf(renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward({ record, lots })) })))
    expect(said({ offersReceived: 38 })).toContain('38 de oferteNumărul e pentru toate loturile împreună.')
    expect(said({ offersReceived: 38 })).toContain('Oferte primitepentru toate loturile')
    // What one offer does not say stays said.
    expect(said({ offersReceived: 1 })).toContain('Numărul e pentru toate loturile împreună. O singură ofertă nu arată de ce nu au fost mai multe.')
    expect(said({ offersReceived: 38, offersReceivedNote: 'often_framework_number' })).not.toContain('toate loturile')
    expect(textOf(renderToStaticMarkup(page({ id: RECORD_ID, read: found() })))).not.toContain('toate loturile')
  })

  it('names the band by what it holds: the number of offers alone, or the firms chosen too', () => {
    const only = renderToStaticMarkup(page({ id: RECORD_ID, read: found() }))
    expect(only).toContain('Câte oferte au fost')
    expect(only).not.toContain('Cum s-a ales')
    const winners = ['ALFA', 'BETA', 'GAMA', 'DELTA'].map((name, index) => ({
      order: index + 1,
      displayKind: 'company',
      fiscalCode: `1483742${index}`,
      name: `${name} TEST SRL`,
      disclosed: true,
    }))
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward({ record: { winnerCount: 4, winners } })) }))).toContain('Cum s-a ales firma')
  })

  it('calls an order and a framework agreement by their own names, on every screen', async () => {
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward({ record: { contractKind: 'call_off' } })) }))).toContain(
      'Este un contract subsecvent: o comandă făcută în baza unui acord-cadru semnat mai devreme.',
    )
    around.year.mockResolvedValue(YEAR)
    render(page({ id: RECORD_ID, read: found(rawAward({ record: { valueKind: 'framework_ceiling', contractKind: 'framework_agreement' } })) }))
    await waitFor(() => expect(document.querySelector('#locul [aria-current="page"]')?.textContent).toContain('acest acord-cadru'))
    expect(document.body).not.toHaveTextContent('acest contract')
    expect(document.querySelector('#anuntul')).toHaveTextContent('Valoarea e limita acordului-cadru, nu bani cheltuiți.')
  })

  it('says a category by its official name, and that there is none only when the API gave none (PROC-008)', () => {
    const raw = rawAward({ record: { cpvCode: '66113000-5' }, lots: [] })
    const award = mapContractAward(raw.award, new Map([['66113000', { ro: 'Servicii de acordare de credit', en: 'Credit granting services' }]]))
    const named = renderToStaticMarkup(page({ id: RECORD_ID, read: { kind: 'found', award, reanchored: false } }))
    expect(named).toContain('Servicii de acordare de credit')
    expect(named).toContain('66113000-5')
    expect(named).not.toContain('Denumirea categoriei nu este disponibilă')
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found(raw) }))).toContain('Denumirea categoriei nu este disponibilă')
  })

  it('names the SEAP notice as text when its address is an API read without a page (owner, 5 Dec 2026)', () => {
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward({ record: { sourceUrl: 'https://e-licitatie.ro/api-pub/NoticeCommon/GetCANoticeList/' } })) }))
    expect(html).toContain('Sursa: SEAP, e-licitatie.ro')
    expect(html).toContain('CAN1123456')
    expect(html).not.toContain('api-pub')
  })

  it('renders only the labelled notice and matching lot text on the detail page', () => {
    const base = rawAward().award
    const raw = {
      award: {
        ...base,
        lots: [{ ...base.lots[0]!, lotOrder: 2 }, ...base.lots],
        descriptions: [
          { lotOrder: 1, text: 'Specific first lot text' },
          { lotOrder: null, text: 'Notice text [e-mail]' },
          { lotOrder: 2, text: 'Specific second lot text' },
          { lotOrder: 99, text: 'An unrelated lot' },
        ],
      },
    }
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found(raw) }))
    expect(html).toContain('Notice text [e-mail]')
    expect(html).toContain('Specific first lot text')
    expect(html).toContain('Specific second lot text')
    expect(html.indexOf('Specific second lot text')).toBeLessThan(html.indexOf('Specific first lot text'))
    expect(html).not.toContain('An unrelated lot')
  })

  it('says a masked, a code-only and a withheld winner as plain text, a person buyer with no link, and a joint win', () => {
    const raw = rawAward({
      record: {
        winnerCount: 3,
        flags: ['joint_win'],
        buyer: { fiscalCode: '30111299', displayKind: 'person_masked', name: 'Maria I***' },
        winners: [
          { order: 1, displayKind: 'person_masked', fiscalCode: '30111222', name: 'Ion P*** PFA', disclosed: true },
          { order: 2, displayKind: 'code_only', fiscalCode: '30111223', name: null, disclosed: false },
          { order: 3, displayKind: 'withheld', fiscalCode: null, name: null, disclosed: null },
        ],
      },
    })
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found(raw) }))
    expect(html).toContain('Ion P*** PFA (CUI 30111222)')
    expect(html).toContain('CUI 30111223 (nume nepublicat)')
    expect(html).toContain('Câștigător nepublicat')
    expect(html).toContain('Maria I*** (CUI 30111299)')
    expect(html).not.toContain('/procurement/suppliers/')
    expect(html).not.toContain('/procurement/institutions/')
    expect(html).toContain('Câștigat de o asociere')
    // None of them is a firm whose page is shown, and the buyer is a person: nothing is asked about them.
    render(page({ id: RECORD_ID, read: found(raw) }))
    expect(around.year).not.toHaveBeenCalled()
    expect(around.category).not.toHaveBeenCalled()
    expect(around.pairs).not.toHaveBeenCalled()
  })

  it('names every winner of a large group, the first ones in the sentence and all of them in the list', () => {
    const winners = ['ALFA', 'BETA', 'GAMA', 'DELTA', 'EPSILON'].map((name, index) => ({
      order: index + 1,
      displayKind: 'company',
      fiscalCode: `1483742${index}`,
      name: `${name} TEST SRL`,
      disclosed: true,
    }))
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward({ record: { winnerCount: 5, winners } })) }))
    expect(textOf(html)).toContain('către Alfa Test SRL, Beta Test SRL și încă 3 firme, în asociere')
    expect(html).toContain('Firmele câștigătoare')
    expect(html).toContain('Epsilon Test SRL')
  })

  it('says an unnamed partner in the sentence and, in a large group, in the list too', () => {
    const named = ['ALFA', 'BETA', 'GAMA'].map((name, index) => ({ order: index + 1, displayKind: 'company', fiscalCode: `1483742${index}`, name: `${name} TEST SRL`, disclosed: true }))
    const partner = { order: 9, displayKind: 'unidentified', fiscalCode: null, name: null, disclosed: null, groupPartner: true }
    const text = (winners: RawCaWinner[]) => textOf(renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward({ record: { winnerCount: winners.length, winners } })) })))
    const short = text([...named.slice(0, 2), partner])
    expect(short).toContain('către Alfa Test SRL, Beta Test SRL și alt partener, în asociere')
    expect(short).not.toContain('Alt partener')
    const long = text([...named, partner])
    expect(long).toContain('către Alfa Test SRL, Beta Test SRL și încă 2 firme, în asociere')
    expect(long).toContain('Alt partener')
  })

  it('says after the sentence that no value is published, never a price that is not there', () => {
    const none = (record: Parameters<typeof rawAward>[0] = {}) => textOf(renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward(record)) })))
    expect(none({ record: { amountLei: null, nativeAmount: null } })).toContain('către Construct Test SRL, pe 8 martie 2024. Valoarea nu e publicată.')
    expect(none({ record: { amountLei: null, nativeAmount: null, valueKind: 'framework_ceiling', contractKind: 'framework_agreement' } })).toContain(
      'a atribuit un acord-cadru către Construct Test SRL, pe 8 martie 2024. Valoarea maximă nu e publicată.',
    )
    expect(none({ record: { amountLei: null, nativeAmount: null, awardDay: null, valueKind: 'framework_ceiling', contractKind: 'framework_agreement' } })).toContain(
      'a atribuit un acord-cadru către Construct Test SRL. Valoarea maximă nu e publicată.',
    )
  })

  it('links a registry-named company outside the direct purchases’ gate to its contract awards, never to a supplier’s page', () => {
    const raw = rawAward({ record: { winners: [{ order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: false }] } })
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found(raw) }))
    expect(html).toContain('href="/procurement/contract-awards/winners/14837428"')
    expect(html).not.toContain('/procurement/suppliers/')
  })

  it('says a framework’s ceiling as the most it may spend, and a price change apart from the amount', () => {
    const raw = rawAward({ record: { valueKind: 'framework_ceiling', contractKind: 'framework_agreement', changeLei: '-3500', changePublicationDay: '2024-09-02' } })
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found(raw) }))
    expect(html).toContain('Acord-cadru')
    expect(html).toContain('Valoarea maximă a acordului-cadru')
    expect(textOf(html)).toContain('Orașul Otopeni a atribuit un acord-cadru către Construct Test SRL, pentru cel mult 1,3 mil. lei, pe 8 martie 2024.')
    expect(html).toContain('−3.500')
    expect(html).toContain('Nu e adunată la valoarea de aici.')
  })

  it('keeps an award before the floor, a missing one and the API’s switch off apart', async () => {
    // The floor the refusal names, whatever year it is; none named: the published period, with no year of the page's own.
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: { kind: 'outside', floor: '2018-01-01' } }))).toMatch(
      /Contractul a fost atribuit înainte de [^.]*2018\. Contractele atribuite înainte de [^.]*2018 nu sunt încă publicate\./u,
    )
    const neutral = renderToStaticMarkup(page({ id: RECORD_ID, read: { kind: 'outside', floor: null } }))
    expect(neutral).toContain('Contractul a fost atribuit înaintea perioadei publicate acum.')
    expect(neutral).not.toMatch(/20\d\d\. Contractele/u)
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: { kind: 'missing' } }))).toContain('Contractul nu a fost găsit')
    read.mockRejectedValue(new CaRecordsOffError())
    render(page({ id: RECORD_ID, off: true }))
    expect(await screen.findByText('Contractul nu este disponibil acum')).toBeInTheDocument()
  })

  it('never shows a kept award once a read fails: the switch off is said, not the older answer', async () => {
    read.mockRejectedValue(new CaRecordsOffError())
    const client = createTestQueryClient()
    client.setQueryData(['procurement', 'contract-award', RECORD_ID], found())
    render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ProcurementContractAwardPage id={RECORD_ID} />
        </TooltipProvider>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Contractul nu este disponibil acum')).toBeInTheDocument()
    expect(screen.queryByText('CONSTRUCT TEST SRL')).toBeNull()
  })

  it('says the winners cannot be named now when the API could not read the names view', () => {
    const raw = rawAward({ record: { winners: [{ order: 1, displayKind: 'withheld', fiscalCode: null, name: null, disclosed: null }] } })
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found({ award: { ...raw.award, disclosureKey: 'unavailable' } }) }))
    expect(html).toContain('Câștigătorii nu pot fi numiți acum: apar fără nume și fără cod fiscal.')
  })

  it('says the contract’s place in the institution’s year, and lists the year’s largest with this one marked', async () => {
    around.year.mockResolvedValue(YEAR)
    render(page({ id: RECORD_ID, read: found() }))
    expect(await screen.findByText('Al doilea ca valoare din 2 contracte atribuite de instituție în 2024.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Pod peste râu/u })).toHaveAttribute('href', '/procurement/contract-awards/e_licitatie:ca:1:1')
    expect(document.querySelector('[aria-current="page"]')?.textContent).toContain('acest contract')
    // Contracts with the same words are told apart by their day.
    expect(screen.getByRole('link', { name: /Pod peste râu/u })).toHaveTextContent('8 mar. 2024')
  })

  it('gives no place to the only contract of a year', async () => {
    around.year.mockResolvedValue({ year: { year: 2024, total: 1, marks: [mark(RECORD_ID, 1_250_000.5, 'Reabilitare')], rank: 1 }, offers: null })
    render(page({ id: RECORD_ID, read: found() }))
    expect(await screen.findByText('Singurul contract atribuit de instituție în 2024.')).toBeInTheDocument()
    expect(screen.queryByText('Cel mai mare al instituției')).toBeNull()
  })

  it('lets a keyboard and a screen reader read how many contracts drew each number of offers', async () => {
    const columns = Array.from({ length: 10 }, (_, index) => ({ offers: index + 1, contracts: index === 3 ? 5 : index === 9 ? 2 : 0 }))
    around.year.mockResolvedValue({ ...YEAR, offers: { columns, known: 7, single: 0 } })
    render(page({ id: RECORD_ID, read: found() }))
    expect(await screen.findByRole('button', { name: 'cu 4 oferte: 5 contracte, acest contract' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'cu 10 oferte sau mai multe: 2 contracte' })).toBeInTheDocument()
  })

  it('opens each party on the award’s year, when the party’s page has it', async () => {
    const winners = [
      { order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: true },
      { order: 2, displayKind: 'company', fiscalCode: '14837429', name: 'ALT TEST SRL', disclosed: false },
    ]
    const searches = (href: string) => [...new Set([...document.querySelectorAll<HTMLAnchorElement>(`a[href="${href}"]`)].map((link) => link.dataset['search']))]
    // A supplier's page starts in 2018; no page goes past the year after the last whole one. The institution is linked from the trail too.
    const next = SEAP_WHOLE_YEAR + 1
    for (const [year, supplier, others] of [[2017, '{}', '{"year":2017}'], [2018, '{"year":2018}', '{"year":2018}'], [next, `{"year":${next}}`, `{"year":${next}}`], [next + 1, '{}', '{}']] as const) {
      const awardDay = `${year}-03-08`
      const { unmount } = render(page({ id: RECORD_ID, read: found(rawAward({ record: { awardDay, winnerCount: 2, winners } })) }))
      expect(searches('/procurement/suppliers/14837428')).toEqual([supplier])
      expect(searches('/procurement/contract-awards/winners/14837429')).toEqual([others])
      expect(searches('/procurement/institutions/4364446')).toEqual([others])
      unmount()
    }
  })

  it('keeps an English reader in English on every way out of the page', async () => {
    language.locale = 'en'
    around.year.mockResolvedValue(YEAR)
    around.pairs.mockResolvedValue([{ code: '14837428', pair: PAIR }])
    const winners = [
      { order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: true },
      { order: 2, displayKind: 'company', fiscalCode: '14837429', name: 'ALT TEST SRL', disclosed: false },
    ]
    const inner = () => [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')]
    const { unmount } = render(page({ id: RECORD_ID, read: found(rawAward({ record: { winnerCount: 2, winners } })) }))
    expect(await screen.findByRole('link', { name: /Pod peste râu/u })).toHaveAttribute('data-search', '{"lang":"en"}')
    expect(inner().map((link) => link.getAttribute('href'))).toEqual(
      expect.arrayContaining([
        '/procurement',
        '/procurement/analytics',
        '/procurement/institutions/4364446',
        '/procurement/suppliers/14837428',
        '/procurement/contract-awards/winners/14837429',
        '/procurement/contract-awards/e_licitatie:ca:1:1',
      ]),
    )
    expect(inner().filter((link) => !link.dataset['search']?.includes('"lang":"en"'))).toEqual([])
    for (const link of screen.getAllByRole('link', { name: 'Orașul Otopeni' })) expect(link).toHaveAttribute('data-search', '{"year":2024,"lang":"en"}')
    unmount()
    // The way back of a page with no award.
    render(page({ id: RECORD_ID, read: { kind: 'missing' } }))
    expect(inner().map((link) => link.dataset['search'])).toEqual(['{"lang":"en"}'])
  })

  it('leaves the year’s band out when the analysis gives no answer, and says a failed read in its place', async () => {
    around.year.mockResolvedValue({ year: null, offers: null })
    const { unmount } = render(page({ id: RECORD_ID, read: found() }))
    await waitFor(() => expect(document.querySelector('#locul')).toBeNull())
    expect(document.querySelector('a[href="#locul"]')).toBeNull()
    unmount()
    // A year whose records have no amount to compare draws nothing.
    around.year.mockResolvedValue({ year: { year: 2024, total: 1, marks: [{ id: RECORD_ID, day: '2024-03-08', amount: null, title: null }], rank: null }, offers: null })
    const bare = render(page({ id: RECORD_ID, read: found() }))
    await waitFor(() => expect(document.querySelector('#locul')).toBeNull())
    bare.unmount()
    around.year.mockRejectedValue(new CaRecordsOffError())
    render(page({ id: RECORD_ID, read: found() }))
    await waitFor(() => expect(document.querySelector('#locul button')).not.toBeNull())
    // The award itself stands.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Reabilitare școala gimnazială nr. 2')
  })

  const OLD_PORTAL = /portalul vechi SEAP/u
  const JOINT = 'Un contract câștigat în asociere e numărat la fiecare firmă.'
  const quiet = { contracts: 0, frameworks: 0, direct: 0, directLei: null }
  const PAIR = {
    years: [
      { ...quiet, year: 2018 },
      { year: 2025, contracts: 5, frameworks: 1, direct: 3, directLei: 10_926 },
      { ...quiet, year: 2026, contracts: 1 },
    ],
    contracts: 6,
    frameworks: 1,
    direct: 3,
    directLei: 10_926,
  }

  it('says each year between the two in one button, how much the tallest lei bar is, and the year not ended', async () => {
    around.pairs.mockResolvedValue([{ code: '14837428', pair: PAIR }])
    render(page({ id: RECORD_ID, read: found() }))
    expect(await screen.findByRole('button', { name: /^2025: 5 contracte, 1 acord-cadru, achiziții directe: 10\.926\slei$/u })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '2018: niciun contract' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '2026: 1 contract, an incomplet' })).toBeInTheDocument()
    expect(document.querySelector('#intre-ei')).toHaveTextContent('achiziții directe, lei (cel mult 10.926 lei într-un an)')
    expect(screen.getByText('2026: an incomplet')).toBeInTheDocument()
    // No purchase in 2018, and one winner: neither caveat has anything to be about.
    expect(screen.queryByText(OLD_PORTAL)).toBeNull()
    expect(screen.queryByText(JOINT)).toBeNull()
  })

  it('warns about early 2018 only when that year holds purchases, and that a joint win counts for each firm only on one', async () => {
    around.pairs.mockResolvedValue([{ code: '14837428', pair: { ...PAIR, years: [{ ...quiet, year: 2018, direct: 4, directLei: 200 }, ...PAIR.years.slice(1)] } }])
    const winners = [
      { order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: true },
      { order: 2, displayKind: 'withheld', fiscalCode: null, name: null, disclosed: null },
    ]
    render(page({ id: RECORD_ID, read: found(rawAward({ record: { winnerCount: 2, winners } })) }))
    expect(await screen.findByText(OLD_PORTAL)).toBeInTheDocument()
    expect(screen.getByText(JOINT)).toBeInTheDocument()
  })

  it('draws every firm’s lei on the one scale whose largest amount the legend says', async () => {
    const small = { ...PAIR, years: PAIR.years.map((year) => (year.directLei === null ? year : { ...year, directLei: 5_463 })), directLei: 5_463 }
    around.pairs.mockResolvedValue([
      { code: '14837428', pair: PAIR },
      { code: '14837429', pair: small },
    ])
    const winners = ['14837428', '14837429'].map((fiscalCode, index) => ({ order: index + 1, displayKind: 'company', fiscalCode, name: `FIRMA ${index + 1} SRL`, disclosed: true }))
    render(page({ id: RECORD_ID, read: found(rawAward({ record: { winnerCount: 2, winners } })) }))
    const bars = (await screen.findAllByRole('button', { name: /^2025: .*achiziții directe/u })).map((year) => year.querySelector<HTMLElement>('.items-end > span')?.style.height)
    expect(bars).toEqual(['100%', '50%'])
    expect(document.querySelector('#intre-ei')).toHaveTextContent('(cel mult 10.926 lei într-un an)')
  })

  it('shows what the institution and the firm did together, and nothing at all when the API gives no figures', async () => {
    const years = [{ year: 2024, contracts: 3, frameworks: 0, direct: 2, directLei: 1500 }]
    around.pairs.mockResolvedValue([{ code: '14837428', pair: { years, contracts: 3, frameworks: 0, direct: 2, directLei: 1500 } }])
    const { unmount } = render(page({ id: RECORD_ID, read: found() }))
    expect(await screen.findByText(/^Din 2018 încoace: 3 contracte, 2 achiziții directe/u)).toBeInTheDocument()
    unmount()
    around.pairs.mockResolvedValue([])
    const none = render(page({ id: RECORD_ID, read: found() }))
    await waitFor(() => expect(document.querySelector('#intre-ei')).toBeNull())
    expect(document.querySelector('a[href="#intre-ei"]')).toBeNull()
    none.unmount()
    // A read that failed is not an answer without figures: the band says so and offers it again.
    around.pairs.mockRejectedValue(new CaRecordsOffError())
    render(page({ id: RECORD_ID, read: found() }))
    await waitFor(() => expect(document.querySelector('#intre-ei button')).not.toBeNull())
  })

  it('moves an earlier build’s id to the current one, the history entry replaced', async () => {
    render(page({ id: 'e_licitatie:ca:99:11', read: { ...found(), reanchored: true } }, 'e_licitatie:ca:99:11'))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/procurement/contract-awards/$id', params: { id: RECORD_ID }, replace: true }))
    navigate.mockClear()
    language.locale = 'en'
    render(page({ id: 'e_licitatie:ca:99:11', read: { ...found(), reanchored: true } }, 'e_licitatie:ca:99:11'))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/procurement/contract-awards/$id', params: { id: RECORD_ID }, search: { lang: 'en' }, replace: true }))
    language.locale = 'ro'
  })
})
