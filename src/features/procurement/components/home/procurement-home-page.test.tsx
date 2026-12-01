import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ProcurementHomeSearch } from '@/schemas/procurement-home'
import { categoriesRead, homeAwards, nationalRead } from '../../lib/home.fixture'
import { ProcurementHomePage, type ProcurementHomeInitialData } from './procurement-home-page'

/**
 * The front door's contract, as far as a unit test holds it: what the loader
 * read is in the HTML the server sends — figures, sentences, the largest
 * contracts with every winner — each band in the owner's order, and each
 * choice written to the URL with its default left out.
 */

const navigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    preload: _preload,
    ...props
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly params?: Record<string, string>
    readonly search?: unknown
    readonly preload?: unknown
  }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return (
      <a href={href} data-search={JSON.stringify(search ?? {})} {...props}>
        {children}
      </a>
    )
  },
  useNavigate: () => navigate,
  useLocation: () => ({ hash: '' }),
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
}))

vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({ searchEntitiesLive: vi.fn() }))
vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: () => ({ data: undefined, isError: false, refetch: vi.fn() }) }))
// The newest month's records are read in the browser; here they never arrive unless a test says so.
vi.mock('../../api/procurement-home-api', () => ({
  fetchProcurementHomeNational: vi.fn(() => new Promise(() => undefined)),
  fetchProcurementHomeCategories: vi.fn(() => new Promise(() => undefined)),
  fetchProcurementHomeRecentDirect: vi.fn(() => new Promise(() => undefined)),
  fetchProcurementHomeAwards: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const INITIAL: ProcurementHomeInitialData = {
  year: 2025,
  national: nationalRead(),
  categories: categoriesRead(),
  awards: homeAwards(),
}

function page(search: ProcurementHomeSearch = {}, initial: ProcurementHomeInitialData = INITIAL) {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <TooltipProvider>
        <ProcurementHomePage search={search} initial={initial} />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

/** The search the page asked the router for, applied to what the URL held. */
function navigatedSearch(previous: ProcurementHomeSearch = {}) {
  const call = navigate.mock.lastCall?.[0] as { search: (previous: ProcurementHomeSearch) => ProcurementHomeSearch; replace: boolean; resetScroll: boolean }
  expect(call.replace).toBe(true)
  expect(call.resetScroll).toBe(false)
  return call.search(previous)
}

describe('ProcurementHomePage', () => {
  beforeEach(() => navigate.mockClear())

  it('sends what the loader read in the server HTML', () => {
    const html = renderToStaticMarkup(page())
    expect(html).toContain('Ce cumpără statul')
    // The four figures and what they count.
    expect(html).toContain('Achiziții directe, 2025')
    expect(html).toContain('Contracte atribuite, 2025')
    expect(html).toContain('Și 88.105 acorduri-cadru')
    expect(html).toContain('2,01\u00a0mil. de cumpărături, fără TVA')
    // Where the money goes, who gets it, and the consortia's share.
    expect(html).toContain('La drumuri, poduri și autostrăzi a mers 37%')
    expect(html).toContain('52% din valoarea contractelor atribuite în 2025 a mers la asocieri de firme; la drumuri, 89%.')
    // The year's largest contracts, from the national contract-award list: an association said as one, every member named.
    expect(html).toContain('Proiectarea și execuția Autostrăzii Brașov – Târgu Mureș – Cluj – Oradea')
    expect(html).toContain('În asociere:')
    expect(html).toContain('Makyol Insaat Sanayi Turizm ve Ticaret A.S. (Câștigător străin) · Ozaltin Insaat Ticaret ve Sanayi A.S. (Câștigător străin)')
    expect(html).toMatch(/6,6\smld\.\slei/u)
    // The source once, with the month the records are complete to.
    expect(html).toContain('date până în mai 2026')
  })

  it('lists the bands in the owner’s order, each after its icon: the map first, the procedures after the years', () => {
    render(page())
    const bar = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    const links = within(bar).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Pe județe', 'Ce se cumpără', 'Cine vinde', 'În timp', 'Cum se cumpără', 'Cele mai noi'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#judete', '#ce', '#cine-vinde', '#in-timp', '#cum', '#recente'])
    expect(links.every((link) => link.querySelector('svg'))).toBe(true)
    // The bands' heads carry their titles alone: no running number over them.
    expect(screen.queryByText(/^0\d \/ /)).toBeNull()
  })

  it('opens a buyer’s procurement page', () => {
    render(page())
    expect(screen.getByRole('link', { name: /Regia Națională a Pădurilor Romsilva/ }).getAttribute('href')).toBe('/procurement/institutions/1590120')
  })

  it('lists the year’s largest contract awards, each opening its own page, and the whole list in the analysis', () => {
    render(page())
    const band = document.getElementById('cine-vinde') as HTMLElement
    const joint = within(band).getByRole('link', { name: /Autostrăzii Brașov/ })
    expect(joint.getAttribute('href')).toBe('/procurement/contract-awards/elicitatie_api_pub:ca:100548706:106357678')
    expect(within(joint).getByText(/În asociere:/u)).toBeInTheDocument()
    // A single winner is named alone, never as an association.
    const solo = within(band).getByRole('link', { name: /Porr Construct SRL/ })
    expect(within(solo).queryByText(/În asociere/u)).toBeNull()
    // Never a legacy contract page, never the coming line.
    expect(band.querySelector('a[href^="/procurement/contracts/"]')).toBeNull()
    expect(within(band).queryByText(/vine în curând/u)).toBeNull()
    // The value is the whole contract's, provisional.
    expect(within(band).getByText(/la o asociere de firme, SEAP nu publică partea fiecăreia/u)).toBeInTheDocument()
    expect(within(band).getAllByRole('button', { name: /provizoriu/u }).length).toBeGreaterThan(0)
    const all = within(band).getByRole('link', { name: 'Vezi toate în analiză' })
    expect(all.getAttribute('href')).toBe('/procurement/analytics')
    expect(JSON.parse(all.getAttribute('data-search') ?? '{}')).toEqual({ tip: 'contracte', perioada: 2025, dupa: 'inregistrari' })
  })

  it('says an award without its published record, and one whose winners are not known, as they are', () => {
    const awards = homeAwards({
      rows: [
        { ...homeAwards().rows[0]!, id: 'a', linked: false, detailsPending: true, title: null, buyer: null, winners: null, joint: false },
        { ...homeAwards().rows[0]!, id: 'b', winners: null, joint: false },
      ],
    })
    render(page({}, { ...INITIAL, awards }))
    const band = document.getElementById('cine-vinde') as HTMLElement
    expect(within(band).getByText('Detaliile nu sunt disponibile acum')).toBeInTheDocument()
    expect(within(band).getAllByRole('link', { name: /Autostrăzii Brașov/ })).toHaveLength(1)
    expect(within(band).queryByText(/În asociere/u)).toBeNull()
  })

  it('lists the newest without amounts when the API withholds the value order, and says an abstaining list is unavailable', () => {
    const rows = homeAwards().rows.map((award) => ({ ...award, value: null }))
    const { unmount } = render(page({}, { ...INITIAL, awards: homeAwards({ rows, newestFirst: true }) }))
    let band = document.getElementById('cine-vinde') as HTMLElement
    expect(within(band).getAllByRole('link', { name: /Autostrăzii Brașov|Porr Construct/u })).toHaveLength(2)
    expect(within(band).queryByText(/lei$/u)).toBeNull()
    expect(within(band).getByText(/cele mai noi întâi/u)).toBeInTheDocument()
    unmount()
    render(page({}, { ...INITIAL, awards: homeAwards({ rows: [], unavailable: true }) }))
    band = document.getElementById('cine-vinde') as HTMLElement
    expect(within(band).getByText('Lista contractelor atribuite nu e disponibilă acum.')).toBeInTheDocument()
    expect(within(band).queryByText(/nu are încă/u)).toBeNull()
  })

  it('fails the largest contracts in their own band, with a retry', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeAwards).mockRejectedValueOnce(new Error('down'))
    render(page({}, { ...INITIAL, awards: undefined }))
    const band = document.getElementById('cine-vinde') as HTMLElement
    await waitFor(() => expect(within(band).getByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument())
    // The other bands stand.
    expect(screen.getByText('Și 88.105 acorduri-cadru')).toBeInTheDocument()
  })

  it('reads the newest complete month’s largest contract awards', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeAwards).mockClear()
    vi.mocked(api.fetchProcurementHomeRecentDirect).mockClear()
    vi.mocked(api.fetchProcurementHomeAwards).mockResolvedValueOnce(homeAwards())
    render(page({ recente: 'contracte' }))
    const band = document.getElementById('recente') as HTMLElement
    await waitFor(() => expect(within(band).getByRole('link', { name: /Porr Construct SRL/ })).toBeInTheDocument())
    expect(vi.mocked(api.fetchProcurementHomeAwards)).toHaveBeenCalledWith({ from: '2026-05', to: '2026-05' }, 8, expect.anything())
    expect(within(band).getByRole('heading', { name: 'Cele mai mari din mai 2026' })).toBeInTheDocument()
    expect(within(band).getByText(/Contractele atribuite cu cea mai mare valoare publicată în mai 2026/u)).toBeInTheDocument()
    // Only the shown population is read.
    expect(vi.mocked(api.fetchProcurementHomeRecentDirect)).not.toHaveBeenCalled()
  })

  it('reads no contracts without their month', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeAwards).mockClear()
    render(page({ recente: 'contracte' }, { ...INITIAL, national: nationalRead({ cutoff: { contract: null, direct: '2026-05' } }) }))
    const band = document.getElementById('recente') as HTMLElement
    expect(within(band).getByText('SEAP nu are încă o lună completă pentru acestea.')).toBeInTheDocument()
    expect(vi.mocked(api.fetchProcurementHomeAwards)).not.toHaveBeenCalled()
  })

  it('still reads and lists the newest direct purchases', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeRecentDirect).mockClear()
    vi.mocked(api.fetchProcurementHomeAwards).mockClear()
    render(page({ recente: 'directe' }))
    await waitFor(() => expect(vi.mocked(api.fetchProcurementHomeRecentDirect)).toHaveBeenCalledWith('2026-05', 8, expect.anything()))
    expect(vi.mocked(api.fetchProcurementHomeAwards)).not.toHaveBeenCalled()
  })

  it('writes each choice to the URL, leaving the default out', () => {
    render(page())
    fireEvent.click(screen.getAllByRole('radio', { name: 'Achiziții directe' })[0]!)
    expect(navigatedSearch()).toEqual({ bani: 'directe' })

    render(page({ bani: 'directe' }))
    // The hero's toggle, the map's, then the categories'.
    fireEvent.click(screen.getAllByRole('radio', { name: 'Contracte' })[2]!)
    expect(navigatedSearch({ bani: 'directe' })).toEqual({ bani: undefined })
  })

  it('shows the direct sellers when the address asks for them', () => {
    render(page({ firme: 'directe' }))
    expect(screen.getByRole('link', { name: /Selgros Cash & Carry SRL/ }).getAttribute('href')).toBe('/procurement/suppliers/11805367')
  })

  it('names the five largest buyers, and the next five on request', async () => {
    const buyers = Array.from({ length: 7 }, (_, index) => ({
      key: String(1000 + index),
      label: `Instituția ${index + 1}`,
      count: 100 - index,
      value: 1_000_000 * (7 - index),
      share: null,
    }))
    const national = nationalRead({ buyers: { contract: nationalRead().buyers.contract, direct: { rankedBy: 'value', rows: buyers } } })
    render(page({}, { ...INITIAL, national }))
    const panel = screen.getByRole('region', { name: /Cine cumpără cel mai mult/ })
    expect(within(panel).getAllByRole('link')).toHaveLength(5)
    // A key press (`detail` 0) takes focus to the first buyer the button added.
    fireEvent.click(within(panel).getByRole('button', { name: 'Arată mai multe' }), { detail: 0 })
    expect(within(panel).getAllByRole('link')).toHaveLength(7)
    await waitFor(() => expect(document.activeElement).toBe(within(panel).getAllByRole('link')[5]))
    expect(within(panel).getByRole('button', { name: 'Arată mai puține' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('mounts on the page’s own words when a client-side navigation has nothing read yet', () => {
    const html = renderToStaticMarkup(page({}, { year: 2025 }))
    expect(html).toContain('Ce cumpără statul')
    // What the page knows before its reads: the figures' terms, every band's head.
    expect(html).toContain('Contracte atribuite, 2025')
    expect(html).toContain('Cât cumpără județul tău')
    expect(html).toContain('Contractele atribuite în 2025, după procedură')
    // Not the figures themselves.
    expect(html).not.toContain('Și 88.105 acorduri-cadru')
    expect(html).not.toContain('date până în')
    expect(html).toContain('aria-busy="true"')
  })
})

describe('ProcurementHomePage without the national read', () => {
  it('keeps the categories, and every band’s anchor', () => {
    const html = renderToStaticMarkup(page({}, { year: 2025, categories: categoriesRead() }))
    expect(html).toContain('La drumuri, poduri și autostrăzi a mers 37%')
    for (const id of ['ce', 'cine-vinde', 'judete', 'in-timp', 'cum', 'recente']) expect(html).toContain(`id="${id}"`)
  })
})
