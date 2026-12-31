import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import type { BuyerProfile } from '../../lib/buyer-model'
import { buyerProfile } from '../../lib/buyer.fixture'
import { mapBuyerContractAwards } from '../../lib/contract-award-model'
import { rawAwards, rawRow } from '../../lib/contract-award.fixture'
import { yearPeriod } from '../../lib/profile-period.fixture'
import { EntityProcurement, EntityProcurementView } from './entity-procurement-view'

/**
 * The entity page's procurement view: a summary in the page's year, its doors
 * into the institution's page on that year and section, every supplier as the
 * API serves it (a reserved group never named, linked or counted as a firm, no
 * person's code anywhere), and the states said once.
 */

const address = vi.hoisted(() => ({ locale: 'ro' }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    hash,
    preload: _preload,
    ...props
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly params?: Record<string, string>
    readonly search?: unknown
    readonly hash?: string
    readonly preload?: unknown
  }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return (
      <a href={href} data-search={JSON.stringify(search ?? {})} data-hash={hash ?? ''} {...props}>
        {children}
      </a>
    )
  },
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: address }]),
}))

const profileRead = vi.hoisted(() => vi.fn())
vi.mock('../../api/procurement-buyer-api', () => ({
  fetchProcurementBuyer: (...args: unknown[]) => profileRead(...args),
}))
const awardsRead = vi.hoisted(() => vi.fn())
vi.mock('../../api/procurement-contract-award-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/procurement-contract-award-api')>()),
  fetchBuyerContractAwards: (...args: unknown[]) => awardsRead(...args),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/** A code that cannot be a person's (month 99), standing in for one: the view must not care which it is. */
const PERSON = '1809901221140'

function view(profile: BuyerProfile, onYear: (year: number) => void = vi.fn()) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <EntityProcurementView profile={profile} busy={false} onYear={onYear} />
    </QueryClientProvider>,
  )
}

const card = (id: string) => document.querySelector<HTMLElement>(`[data-card="${id}"]`)
const doorsOf = (root: ParentNode = document) =>
  [...root.querySelectorAll('a[data-door]')].map((link) => ({
    href: link.getAttribute('href'),
    hash: link.getAttribute('data-hash'),
    search: JSON.parse(link.getAttribute('data-search') ?? '{}') as Record<string, unknown>,
  }))
const analyticsSearches = (root: ParentNode = document) =>
  [...root.querySelectorAll('a[href="/procurement/analytics"]')].map((link) => JSON.parse(link.getAttribute('data-search') ?? '{}') as Record<string, unknown>)

const NONE = { count: 0, valued: 0, value: null, suppliers: 0 }

describe('EntityProcurementView', () => {
  beforeEach(() => {
    address.locale = 'ro'
    profileRead.mockReset()
    profileRead.mockImplementation(() => new Promise(() => undefined))
    awardsRead.mockReset()
    awardsRead.mockImplementation(() => new Promise(() => undefined))
  })

  it('opens every door on the institution page at the year shown and the right section', () => {
    view(buyerProfile())
    const page = '/procurement/institutions/4364446'
    expect(doorsOf(card('cifre')!)).toEqual([{ href: page, hash: '', search: { year: 2025 } }])
    expect(doorsOf(card('ani')!)).toEqual([{ href: page, hash: 'ani', search: { year: 2025, timp: 'luni' } }])
    expect(doorsOf(card('de-la-cine')!)).toEqual([{ href: page, hash: 'de-la-cine', search: { year: 2025 } }])
    expect(doorsOf(card('mai-mult')!).map((door) => door.hash)).toEqual(['ce', 'contracte', 'cele-mai-mari', 'despre'])
    expect(doorsOf(card('mai-mult')!).every((door) => door.href === page && door.search.year === 2025)).toBe(true)
    // The analysis: always on the institution, its figures on the year shown.
    const searches = analyticsSearches()
    expect(searches.length).toBeGreaterThan(0)
    expect(searches.every((search) => search.cumparator === 4364446)).toBe(true)
    expect(analyticsSearches(card('cifre')!)).toEqual([
      { cumparator: 4364446, perioada: 2025, dupa: 'inregistrari' },
      { tip: 'contracte', cumparator: 4364446, perioada: 2025, dupa: 'inregistrari' },
      // By firm: the analysis's default grouping, left out of the address.
      { cumparator: 4364446, perioada: 2025 },
    ])
  })

  it('leads a period with contracts only to the parts the institution page has for it', () => {
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    view(buyerProfile({ direct: none, directSuppliers: { rankedBy: 'value', rows: [] } }))
    expect(doorsOf(card('mai-mult')!).map((door) => door.hash)).toEqual(['contracte', 'despre'])
    expect(doorsOf(card('de-la-cine')!).map((door) => door.hash)).toEqual(['contracte'])
  })

  it('lists the newest five contract awards, with the whole list and the largest behind their doors', async () => {
    const rows = Array.from({ length: 7 }, (_, index) => rawRow({ recordId: `e_licitatie:ca:1:${index}`, title: `Contract ${index + 1}`, awardDay: `2025-12-${String(20 - index).padStart(2, '0')}` }))
    const window = { floor: '2018-01-01', from: '2025-01-01', to: '2025-12-31' }
    awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ rows, summary: { window, recordCount: 7 }, records: { window, total: 7 } })))
    view(buyerProfile())
    const awards = card('contracte')!
    await waitFor(() => expect(within(awards).getAllByRole('listitem')).toHaveLength(5))
    expect(awardsRead).toHaveBeenCalledWith(expect.objectContaining({ cui: '4364446', from: '2025-01-01', to: '2025-12-31', sort: 'awardDayDesc', page: 1 }), expect.anything())
    expect(within(awards).getByRole('link', { name: 'Contract 1' })).toHaveAttribute('href', '/procurement/contract-awards/e_licitatie:ca:1:0')
    expect(doorsOf(awards)).toEqual([
      { href: '/procurement/institutions/4364446', hash: 'contracte', search: { year: 2025 } },
      { href: '/procurement/institutions/4364446', hash: 'contracte', search: { year: 2025, ordine: 'valoare' } },
    ])
    expect(awards.textContent).toContain('Toate cele 7 din 2025')
  })

  it('leads to the first suppliers, which is what the institution page lists', () => {
    view(buyerProfile())
    const link = within(card('de-la-cine')!).getByRole('link', { name: 'Primii furnizori la achizițiile directe' })
    expect(link).toHaveAttribute('href', expect.stringContaining('/procurement/institutions/4364446'))
    expect(card('de-la-cine')!.textContent).not.toContain('Toți furnizorii')
  })

  it('promises the whole list of contracts only where the institution page holds them all', async () => {
    const window = { floor: '2018-01-01', from: '2025-01-01', to: '2025-12-31' }
    for (const [total, label] of [[50, 'Toate cele 50 din 2025'], [51, 'Contractele, pe anunțuri']] as const) {
      const rows = Array.from({ length: 6 }, (_, index) => rawRow({ recordId: `e_licitatie:ca:1:${index}` }))
      awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ rows, summary: { window, recordCount: total }, records: { window, total } })))
      view(buyerProfile())
      expect(await within(card('contracte')!).findByRole('link', { name: label })).toHaveAttribute('href', expect.stringContaining('/procurement/institutions/4364446'))
      cleanup()
    }
  })

  it('keeps an English reader in English on the way to a contract', async () => {
    address.locale = 'en'
    const window = { floor: '2018-01-01', from: '2025-01-01', to: '2025-12-31' }
    awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ rows: [rawRow({ title: 'Contract 1' })], summary: { window }, records: { window } })))
    view(buyerProfile())
    expect(await within(card('contracte')!).findByRole('link', { name: 'Contract 1' })).toHaveAttribute('data-search', '{"lang":"en"}')
  })

  it('shows five firms by direct purchases, a reserved group kept, unnamed and unlinked, never counted as a firm', () => {
    const base = buyerProfile()
    const firm = (cui: string, name: string, value: number) => ({ cui, count: 2, value, share: 0.05, displayKind: 'company', displayName: name })
    const group = { cui: 'natural_person', count: 50, value: 9_000_000, share: 0.25, displayKind: null, displayName: null }
    const rows = [group, ...base.directSuppliers!.rows, firm('14837428', 'Sixth SRL', 1_000_000), firm('14837436', 'Seventh SRL', 900_000)]
    view(buyerProfile({ directSuppliers: { rankedBy: 'value', rows } }))
    const who = card('de-la-cine')!
    const items = [...who.querySelectorAll('li')]
    expect(items).toHaveLength(6)
    const people = items.find((item) => item.textContent?.startsWith('Persoane fizice'))!
    expect(people.querySelector('a')).toBeNull()
    expect(who.textContent).not.toContain('Sixth SRL')
    expect([...who.querySelectorAll('a[href^="/procurement/suppliers/"]')]).toHaveLength(5)
    // The institution page's sentence: nothing about „the first" when a reserved group leads.
    expect(who.textContent).not.toMatch(/Primul furnizor|primii/u)
  })

  it('keeps an English reader in English on the way to a supplier, and to what was bought from it', () => {
    address.locale = 'en'
    view(buyerProfile())
    const list = within(card('de-la-cine')!).getByRole('list', { name: /Furnizorii achizițiilor directe/u })
    const links = within(list).getAllByRole('link')
    expect(links.filter((link) => link.getAttribute('href')?.startsWith('/procurement/suppliers/'))).toHaveLength(5)
    expect(links.filter((link) => !link.getAttribute('data-search')?.includes('"lang":"en"')).map((link) => link.getAttribute('href'))).toEqual([])
  })

  it('keeps an English reader in English at every door to the institution’s own page', () => {
    address.locale = 'en'
    view(buyerProfile())
    const doors = [...document.querySelectorAll('a[href^="/procurement/institutions/"]')]
    expect(doors.length).toBeGreaterThan(3)
    expect(doors.filter((door) => !door.getAttribute('data-search')?.includes('"lang":"en"')).map((door) => door.textContent)).toEqual([])
  })

  it('never names, prints or links a person’s code: through the profile’s and the contract awards’ own mapping', async () => {
    const api = await vi.importActual<typeof import('../../api/procurement-buyer-api')>('../../api/procurement-buyer-api')
    const { periodOf } = await import('../../lib/profile-period')
    const period = periodOf(2025, 2025, { direct: '2026-05', contract: '2026-05' })
    const raw: Record<string, unknown> = {}
    for (const field of api.buyerProfileFields('4364446', period, 2025)) {
      raw[field.alias] =
        field.kind === 'stats'
          ? { blocks: [{ recordCount: '12', withValueCount: '12', valueAwardedSum: '1000000' }] }
          : field.kind === 'series'
            ? [{ points: [{ bucket: '2025', value: '1000000' }] }]
            : field.kind === 'concentration'
              ? [{ supplierCount: 9, top1Share: '0.4', top5Share: '0.9' }]
              : [{ rankedBy: 'value', buckets: [] }]
    }
    const bucket = (key: string, displayKind: string | null, displayName: string | null, share: string) => ({ key, kind: 'top', displayKind, displayName, recordCount: '3', valueSum: '120000', shareOfScope: share })
    raw.directSuppliers = [{ rankedBy: 'value', buckets: [bucket('30153499', 'company', 'Upper Level SRL', '0.4'), bucket(PERSON, 'code_only', null, '0.2'), bucket('30111222', 'person_masked', 'Ion P*** PFA', '0.1')] }]
    raw.awardSuppliers = [{ rankedBy: 'count', buckets: [bucket(PERSON, 'company', 'ION POPESCU', '0.5'), bucket('16634489', 'company', 'Construct & Acting SRL', '0.5')] }]
    const profile: BuyerProfile = {
      ...api.mapBuyerProfile(raw, '4364446', period, 2025, { direct: '2026-05', contract: '2026-05' }),
      names: new Map(),
      supplierYears: [],
      firmsByYear: null,
      countyShare: null,
      partial: false,
      namesUnread: false,
    }
    const window = { floor: '2018-01-01', from: '2025-01-01', to: '2025-12-31' }
    const winner = (order: number, displayKind: string, name: string | null) => ({ order, displayKind, fiscalCode: PERSON, name, disclosed: false })
    // Every kind a person's code can come under, two to a row (the summary names two winners).
    const rows = [
      rawRow({ recordId: 'e_licitatie:ca:1:1', awardDay: '2025-06-02', winnerCount: 2, winners: [winner(1, 'natural_person', 'ION POPESCU'), winner(2, 'withheld', 'ION POPESCU')] }),
      rawRow({ recordId: 'e_licitatie:ca:1:2', awardDay: '2025-06-01', winnerCount: 2, winners: [winner(1, 'person_masked', 'Ion P*** PFA'), winner(2, 'code_only', null)] }),
      rawRow({ recordId: 'e_licitatie:ca:1:3', awardDay: '2025-05-30', winnerCount: 2, winners: [winner(1, 'person_masked', null), winner(2, 'company', null)] }),
    ]
    awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ rows, summary: { window }, records: { window, total: 3 } })))
    view(profile)
    await waitFor(() => expect(within(card('contracte')!).getAllByRole('listitem')).toHaveLength(3))
    expect(card('contracte')!.textContent).toContain('Ion P*** PFA')
    expect(card('contracte')!.textContent).toContain('Câștigător nepublicat')
    expect(document.body.innerHTML).not.toContain(PERSON)
    expect(document.body.innerHTML).not.toMatch(/\d{13}/u)
    expect(document.body.textContent).not.toContain('ION POPESCU')
    const hrefs = [...document.querySelectorAll('a')].map((link) => `${link.getAttribute('href') ?? ''} ${link.getAttribute('data-search') ?? ''}`)
    expect(hrefs.some((href) => href.includes('30111222'))).toBe(false)
    expect(analyticsSearches().every((search) => search.furnizor === undefined || /^\d{2,10}$/u.test(String(search.furnizor)))).toBe(true)
    expect(hrefs.some((href) => href.startsWith('/procurement/suppliers/30153499'))).toBe(true)
  })

  it('says a year before the contract awards’ floor from the awards read, never „no contract awarded"', async () => {
    const window = { floor: '2018-01-01', from: '2016-01-01', to: '2016-12-31' }
    awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ rows: [], summary: { window, recordCount: 0, valuedCount: 0, identityReviewCount: 0 }, records: { window, total: 0 } })))
    // The profile's years start at the year asked, as its mapping does.
    view(buyerProfile({ period: yearPeriod(2016), firstYear: 2016, direct: NONE, directPrev: null, awards: NONE, frameworks: 0, directPublished: false }))
    const empty = card('gol')!
    expect(within(empty).getByRole('heading', { name: 'Achiziții publice, 2016' })).toBeInTheDocument()
    // Nothing said about the contracts while their read is on its way.
    expect(empty.textContent).not.toContain('Niciun contract')
    await waitFor(() => expect(empty.textContent).toContain('Contractele atribuite înainte de 1 ianuarie 2018 nu sunt încă publicate.'))
    expect(empty.textContent).toContain('Achizițiile directe sunt publicate din 2018.')
    expect(empty.textContent).not.toContain('Niciun contract')
    // The chart says the years before the floor unpublished, never none; one read for the card and the chart.
    const chart = card('ani')!
    expect(within(chart).getByRole('button', { name: /^2016,/u })).toHaveAttribute('aria-label', '2016, achiziții directe nepublicate, contracte atribuite nepublicate (înainte de 2018)')
    expect(within(chart).getByRole('button', { name: /^2018,/u }).getAttribute('aria-label')).not.toContain('nepublicate (înainte de 2018)')
    expect(awardsRead).toHaveBeenCalledTimes(1)
    expect(awardsRead).toHaveBeenCalledWith(expect.objectContaining({ from: '2016-01-01', to: '2016-12-31' }), expect.anything())
    // The years chart stays, to pick another year; no suppliers or contracts card.
    expect(card('ani')).not.toBeNull()
    expect(card('de-la-cine')).toBeNull()
    expect(card('contracte')).toBeNull()
  })

  it('marks no year unpublished in the chart when the contract awards cannot be read', async () => {
    awardsRead.mockRejectedValue(new Error('down'))
    view(buyerProfile({ period: yearPeriod(2016), firstYear: 2016, direct: NONE, directPrev: null, awards: NONE, frameworks: 0, directPublished: false }))
    await waitFor(() => expect(awardsRead).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))
    const chart = card('ani')!
    expect(chart.textContent).not.toContain('contracte atribuite nepublicate')
    expect(within(chart).getByRole('button', { name: /^2016,/u }).getAttribute('aria-label')).not.toContain('înainte de')
    expect(card('gol')!.textContent).not.toContain('Niciun contract')
  })

  it('says how the last month is chosen in the years’ note, which an empty year keeps too', async () => {
    view(buyerProfile())
    fireEvent.click(within(card('ani')!).getByRole('button', { name: 'Despre aceste cifre' }))
    expect(await screen.findByText(/Anul incomplet merge până la ultima lună cu destule date în SEAP\..* Ne oprim la ultima lună încheiată/u)).toBeInTheDocument()
  })

  it('captions the suppliers by the basis the API ranked them on, and a contract-only year by its winners', async () => {
    const base = buyerProfile()
    view(buyerProfile({ directSuppliers: { ...base.directSuppliers!, rankedBy: 'count' } }))
    expect(card('de-la-cine')!.textContent).toContain('Furnizorii achizițiilor directe, după număr, 2025')
    // Its note says the shares are of the purchases' number.
    fireEvent.click(within(card('de-la-cine')!).getByRole('button', { name: 'Despre aceste cifre' }))
    expect(await screen.findByText('Părțile sunt din numărul achizițiilor directe, nu din valoarea lor. Contractele sunt numărate, nu adunate în lei.')).toBeInTheDocument()
    expect(screen.queryByText(/Părțile sunt din valoarea/u)).toBeNull()
    cleanup()
    view(buyerProfile({ direct: NONE, directPrev: null, directSuppliers: null }))
    const who = card('de-la-cine')!
    expect(who.textContent).toContain('Câștigătorii contractelor atribuite, după număr, 2025')
    expect(who.textContent).not.toContain('Furnizorii achizițiilor directe')
    expect(within(who).getByRole('link', { name: /Toți câștigătorii contractelor/u })).toBeInTheDocument()
    // The institution page lists 50, agreements among them: past that, or with an unknown count, the link promises no whole list.
    for (const [count, frameworks, label] of [
      [49, 1, 'Toți câștigătorii contractelor'],
      [50, 1, 'Contractele, pe anunțuri'],
      [null, 0, 'Contractele, pe anunțuri'],
      [3, null, 'Contractele, pe anunțuri'],
    ] as const) {
      cleanup()
      view(buyerProfile({ direct: NONE, directPrev: null, directSuppliers: null, awards: { ...base.awards, count }, frameworks }))
      expect(within(card('de-la-cine')!).getByRole('link', { name: label })).toBeInTheDocument()
    }
  })

  it('shows no direct-purchase figure when their value is not served, never „none"', () => {
    view(buyerProfile({ direct: { count: 3, valued: 0, value: null, suppliers: null }, directPrev: null }))
    const figures = card('cifre')!
    expect(figures.textContent).not.toMatch(/niciuna/u)
    expect(figures.textContent).not.toContain('Achiziții directe')
    expect(figures.textContent).toContain('Contracte atribuite')
  })

  it('says a period with no record once, then the years and the doors', () => {
    view(buyerProfile({ direct: NONE, awards: NONE, frameworks: 0 }))
    expect(screen.getByRole('heading', { name: 'Nicio achiziție în 2025' })).toBeInTheDocument()
    expect(card('cifre')).toBeNull()
    expect(card('de-la-cine')).toBeNull()
    expect(card('contracte')).toBeNull()
    expect(card('ani')).not.toBeNull()
    expect(doorsOf(card('mai-mult')!).map((door) => door.hash)).toEqual(['despre'])
    expect(awardsRead).not.toHaveBeenCalled()
  })

  it('says once that the institution has no record at all', () => {
    view(buyerProfile({ direct: NONE, awards: NONE, frameworks: 0, directYears: [], awardYears: [] }))
    expect(screen.getByRole('heading', { name: 'Nicio achiziție publicată' })).toBeInTheDocument()
    expect(document.querySelectorAll('[data-card]')).toHaveLength(1)
  })

  it('changes the year from a bar of the years chart', () => {
    const onYear = vi.fn()
    view(buyerProfile(), onYear)
    const chart = card('ani')!
    expect(within(chart).getByRole('button', { name: /^2025,/u })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(chart).getByRole('button', { name: /^2024,/u }))
    expect(onYear).toHaveBeenCalledWith(2024)
  })
})

describe('EntityProcurement', () => {
  beforeEach(() => {
    profileRead.mockReset()
    awardsRead.mockReset()
    awardsRead.mockImplementation(() => new Promise(() => undefined))
  })

  it('reads the profile for the entity page’s year as it is, and shows it', async () => {
    profileRead.mockResolvedValue(buyerProfile({ period: yearPeriod(2023), directPrev: null }))
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <EntityProcurement cui="4364446" year={2023} onYear={vi.fn()} />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Achiziții publice, 2023' })).toBeInTheDocument()
    expect(profileRead).toHaveBeenCalledWith('4364446', 2023, expect.anything())
  })

  it('reads the year asked at once and keeps the previous one dimmed and inert until it lands', async () => {
    profileRead.mockResolvedValueOnce(buyerProfile())
    const client = createTestQueryClient()
    const tree = (year: number) => (
      <QueryClientProvider client={client}>
        <EntityProcurement cui="4364446" year={year} onYear={vi.fn()} />
      </QueryClientProvider>
    )
    const { rerender } = render(tree(2025))
    await screen.findByRole('heading', { name: 'Achiziții publice, 2025' })
    profileRead.mockImplementation(() => new Promise(() => undefined))
    rerender(tree(2024))
    await waitFor(() => expect(profileRead).toHaveBeenLastCalledWith('4364446', 2024, expect.anything()))
    const shown = screen.getByRole('heading', { name: 'Achiziții publice, 2025' }).closest('[aria-busy]')!
    expect(shown).toHaveAttribute('aria-busy', 'true')
    expect(shown).toHaveAttribute('inert')
  })

  it('offers a retry when the profile cannot be read', async () => {
    profileRead.mockRejectedValue(new Error('down'))
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <EntityProcurement cui="4364446" year={2025} onYear={vi.fn()} />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('button', { name: /încearcă|reîncearcă|retry/iu })).toBeInTheDocument()
  })
})
