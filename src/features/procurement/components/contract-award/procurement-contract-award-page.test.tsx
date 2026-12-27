import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { createTestQueryClient } from '@/test/test-utils'
import { mapContractAward } from '../../lib/contract-award-model'
import { rawAward, RECORD_ID } from '../../lib/contract-award.fixture'
import { ProcurementContractAwardPage, type ProcurementContractAwardInitialData } from './procurement-contract-award-page'

const navigate = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const language = vi.hoisted(() => ({ locale: 'ro' }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search: _search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: unknown }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return (
      <a href={href} {...props}>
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

/** One contract award from procurement v3 (PROC-KB0Z step 1), as the server renders it and the browser reads it. */
describe('ProcurementContractAwardPage', () => {
  beforeEach(() => {
    navigate.mockClear()
    read.mockReset()
    read.mockImplementation(() => new Promise(() => undefined))
  })
  afterEach(cleanup)

  it('says beside a buyer’s name taken from SEAP that it is, and beside no other (owner, 25 December 2026)', () => {
    const raw = rawAward()
    const withSource = (nameSource: string | null) => ({ ...raw, award: { ...raw.award, record: { ...raw.award.record, buyer: { fiscalCode: '24822890', displayKind: 'authority', name: 'ASOCIATIA ECONEAMT', nameSource } } } })
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found(withSource('portal')) }))).toContain('Nume preluat din SEAP')
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found(withSource('registry')) }))).not.toContain('Nume preluat din SEAP')
  })

  it('server-renders the award: its amount as awarded, the buyer’s page, the winner’s, the lot’s estimate as an estimate, the notice', () => {
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found() }))
    expect(html).toContain('Reabilitare școala gimnazială nr. 2')
    expect(html).toContain('Valoarea atribuită')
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
      const term = [...container.querySelectorAll('dt')].find((item) => item.textContent === 'Oferte primite')
      const said = term?.nextElementSibling?.textContent ?? null
      unmount()
      return said
    }
    expect(offers(4)).toBe('4')
    expect(offers(1)).toBe(`1${one}`)
    expect(offers(52, 'often_framework_number')).toBe(`52${callOff}`)
    // A call-off with one offer: its own hint alone.
    expect(offers(1, 'often_framework_number')).toBe(`1${callOff}`)
    expect(offers(null)).toBeNull()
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
    expect(html).toContain('Sursa')
    expect(html).toContain('Anunțul în SEAP')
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
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: found() }))).not.toContain('award-description-title')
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
    expect(html).toContain('−3.500')
    expect(html).toContain('neadunată la valoare')
  })

  it('keeps an award before the floor, a missing one and the API’s switch off apart', async () => {
    // The floor the refusal names, whatever year it is; none named: the published period, with no year of the page's own.
    expect(renderToStaticMarkup(page({ id: RECORD_ID, read: { kind: 'outside', floor: '2018-01-01' } }))).toMatch(/Contractul a fost atribuit înainte de [^.]*2018\. Contractele atribuite înainte de [^.]*2018 nu sunt încă publicate\./u)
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

  it('says a framework’s footer as its maximum, not an award', () => {
    const html = renderToStaticMarkup(page({ id: RECORD_ID, read: found(rawAward({ record: { valueKind: 'framework_ceiling', contractKind: 'framework_agreement' } })) }))
    expect(html).toContain('Valoarea e cea maximă a acordului-cadru, nu o plată.')
    expect(html).not.toContain('Valoarea e cea atribuită, nu o plată.')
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
