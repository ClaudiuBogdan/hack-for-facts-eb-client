import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ProcurementHomeSearch } from '@/schemas/procurement-home'
import { categoriesRead, homeAwards, nationalRead, sellersRanking, trendsRead } from '../../lib/home.fixture'
import { ProcurementHomePage, type ProcurementHomeInitialData } from './procurement-home-page'

/**
 * The front door's contract, as far as a unit test holds it: what the loader
 * read is in the HTML the server sends — figures, sentences, the largest
 * contracts with every winner — each band in the owner's order, and each
 * choice written to the URL with its default left out. The charts' reads are
 * the browser's: nothing of theirs is in the server HTML.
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
// The charts' reads (browser only): answered at once.
vi.mock('../../api/procurement-home-trends-api', () => ({
  fetchProcurementHomeTrends: vi.fn(async () => trendsRead()),
}))
vi.mock('../../api/procurement-analytics-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/procurement-analytics-api')>()),
  readAnalyticsCutoff: vi.fn(async () => ({ direct: '2026-05', contract: '2026-05', builds: { direct: 'd1', contract: 'c1' }, build: 'd1|c1', contractFloor: '2024-01-01', disclosure: 'k1' })),
  readRanking: vi.fn(async () => sellersRanking()),
  readConcentration: vi.fn(async () => ({ firms: 71_342, top1: 0.0127, top5: 0.0272 })),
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
    // Where the money goes, and the largest buyer's served share of the contracts' value, in the hero.
    expect(html).toContain('La drumuri, poduri și autostrăzi a mers 37%')
    expect(html).toContain('din valoarea contractelor vine de la un singur cumpărător: Compania Națională de Investiții Rutiere S.A.')
    // The year's largest contracts, from the national contract-award list: an association said as one, every member named.
    expect(html).toContain('Proiectarea și execuția Autostrăzii Brașov – Târgu Mureș – Cluj – Oradea')
    expect(html).toContain('În asociere:')
    expect(html).toContain('Makyol Insaat Sanayi Turizm ve Ticaret A.S. (Câștigător străin) · Ozaltin Insaat Ticaret ve Sanayi A.S. (Câștigător străin)')
    expect(html).toMatch(/6,6\smld\.\slei/u)
    // The source once, with the month the records are complete to.
    expect(html).toContain('date până în mai 2026')
  })

  it('lists the bands in the owner’s order, each after its icon: the map first, then a band per question', () => {
    render(page())
    const bar = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    const links = within(bar).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Pe județe', 'Ce se cumpără', 'Contracte mari', 'Cine cumpără', 'Cine vinde', 'Cum', 'În timp', 'Cele mai noi'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#judete', '#ce', '#mari', '#cine-cumpara', '#cine-vinde', '#cum', '#in-timp', '#recente'])
    expect(links.every((link) => link.querySelector('svg'))).toBe(true)
    // The bands' heads carry their titles alone: no running number over them.
    expect(screen.queryByText(/^0\d \/ /)).toBeNull()
    // The figures come before the map, and the bands follow the bar's order.
    const ids = [...document.querySelectorAll('section[id]')].map((band) => band.id)
    expect(ids).toEqual(['judete', 'ce', 'mari', 'cine-cumpara', 'cine-vinde', 'cum', 'in-timp', 'recente'])
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(figures.compareDocumentPosition(document.getElementById('judete') as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('says what stands out in the hero, each figure as served and a link to its band', async () => {
    render(page())
    const panel = screen.getByRole('region', { name: 'Ce iese în evidență în 2025' })
    // The server's reads at once: the first category's served share, the largest award, the first buyer's share.
    expect(within(panel).getByRole('link', { name: /37%.*drumuri, poduri și autostrăzi/u }).getAttribute('href')).toBe('#ce')
    expect(within(panel).getByRole('link', { name: /6,6\smld\.\slei.*cel mai mare contract/u }).getAttribute('href')).toBe('#mari')
    expect(within(panel).getByRole('link', { name: /12%.*Compania Națională de Investiții Rutiere/u }).getAttribute('href')).toBe('#cine-cumpara')
    // The browser's two reads when they land: the `joint` group's share, the first value band's count.
    await waitFor(() => expect(within(panel).getByRole('link', { name: /64%.*în asociere/u }).getAttribute('href')).toBe('#cine-vinde'))
    await waitFor(() => expect(within(panel).getByRole('link', { name: /1,07\smil\..*sub 1\.000 de lei/u }).getAttribute('href')).toBe('#cum'))
  })

  it('opens on the direct purchases’ buyers, each a link to its procurement page', () => {
    render(page())
    const band = document.getElementById('cine-cumpara') as HTMLElement
    expect(within(band).getByRole('link', { name: /Regia Națională a Pădurilor Romsilva/ }).getAttribute('href')).toBe('/procurement/institutions/1590120')
  })

  it('ranks the contracts’ buyers by awarded value when the address asks, each at its served share', () => {
    render(page({ cumparatori: 'contracte' }))
    const band = document.getElementById('cine-cumpara') as HTMLElement
    expect(within(band).getByRole('link', { name: /Compania Națională de Investiții Rutiere/ }).getAttribute('href')).toBe('/procurement/institutions/36727850')
    expect(within(band).getByText(/Compania Națională de Investiții Rutiere S\.A\.: 12,2% din valoarea contractelor din 2025\./u)).toBeInTheDocument()
    // The rest of the bar is the API's own bucket, at its served share.
    expect(within(band).getAllByText('54,7%').length).toBeGreaterThan(0)
    const all = within(band).getByRole('link', { name: 'Toți cumpărătorii' })
    expect(JSON.parse(all.getAttribute('data-search') ?? '{}')).toMatchObject({ tip: 'contracte', perioada: 2025 })
  })

  it('lists the year’s largest contract awards, each opening its own page, and the whole list in the analysis', () => {
    render(page())
    const band = document.getElementById('mari') as HTMLElement
    const joint = within(band).getByRole('link', { name: /Autostrăzii Brașov/ })
    expect(joint.getAttribute('href')).toBe('/procurement/contract-awards/elicitatie_api_pub:ca:100548706:106357678')
    expect(within(joint).getByText(/În asociere:/u)).toBeInTheDocument()
    // A single winner is named alone, never as an association.
    const solo = within(band).getByRole('link', { name: /Porr Construct SRL/ })
    expect(within(solo).queryByText(/În asociere/u)).toBeNull()
    // Never a legacy contract page, never the coming line.
    expect(band.querySelector('a[href^="/procurement/contracts/"]')).toBeNull()
    expect(within(band).queryByText(/vine în curând/u)).toBeNull()
    // Provisional, said at the band's head; a spike per award with a value, each a button that says it.
    expect(within(band).getAllByRole('button', { name: /provizoriu/u }).length).toBeGreaterThan(0)
    expect(within(band).getAllByRole('button', { name: /mld\.\slei/u }).length).toBe(homeAwards().rows.length)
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
    const band = document.getElementById('mari') as HTMLElement
    expect(within(band).getByText('Detaliile nu sunt disponibile acum')).toBeInTheDocument()
    expect(within(band).getAllByRole('link', { name: /Autostrăzii Brașov/ })).toHaveLength(1)
    expect(within(band).queryByText(/În asociere/u)).toBeNull()
  })

  it('lists the newest without amounts when the API withholds the value order, and says an abstaining list is unavailable', () => {
    const rows = homeAwards().rows.map((award) => ({ ...award, value: null }))
    const { unmount } = render(page({}, { ...INITIAL, awards: homeAwards({ rows, newestFirst: true }) }))
    let band = document.getElementById('mari') as HTMLElement
    expect(within(band).getAllByRole('link', { name: /Autostrăzii Brașov|Porr Construct/u })).toHaveLength(2)
    expect(within(band).queryByText(/lei$/u)).toBeNull()
    // No value, no spike; and the hero names no largest.
    expect(within(band).queryByRole('button', { name: /lei/u })).toBeNull()
    expect(screen.queryByRole('link', { name: /cel mai mare contract/u })).toBeNull()
    expect(within(band).getByText(/cele mai noi întâi/u)).toBeInTheDocument()
    unmount()
    render(page({}, { ...INITIAL, awards: homeAwards({ rows: [], unavailable: true }) }))
    band = document.getElementById('mari') as HTMLElement
    expect(within(band).getByText('Lista contractelor atribuite nu e disponibilă acum.')).toBeInTheDocument()
    expect(within(band).queryByText(/nu are încă/u)).toBeNull()
  })

  it('fails the largest contracts in their own band, with a retry', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeAwards).mockRejectedValueOnce(new Error('down'))
    render(page({}, { ...INITIAL, awards: undefined }))
    const band = document.getElementById('mari') as HTMLElement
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
    expect(within(band).getByText('SEAP nu are încă o lună cu destule date pentru acestea.')).toBeInTheDocument()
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
    const what = document.getElementById('ce') as HTMLElement
    fireEvent.click(within(what).getByRole('radio', { name: 'Achiziții directe' }))
    expect(navigatedSearch()).toEqual({ bani: 'directe' })
    const buyers = document.getElementById('cine-cumpara') as HTMLElement
    fireEvent.click(within(buyers).getByRole('radio', { name: 'Contracte' }))
    expect(navigatedSearch()).toEqual({ cumparatori: 'contracte' })
  })

  it('drops a choice from the URL when it is the default again', () => {
    render(page({ bani: 'directe' }))
    const what = document.getElementById('ce') as HTMLElement
    fireEvent.click(within(what).getByRole('radio', { name: 'Contracte' }))
    expect(navigatedSearch({ bani: 'directe' })).toEqual({ bani: undefined })
  })

  it('says who wins the contracts: the association’s share and the unnamed as the API serves them, never a link', async () => {
    render(page())
    const band = document.getElementById('cine-vinde') as HTMLElement
    await waitFor(() => expect(within(band).getByRole('link', { name: /Porr Construct SRL/ }).getAttribute('href')).toBe('/procurement/suppliers/14273221'))
    // The reserved group is a plain row, named by what it holds.
    expect(within(band).getByText('Contracte în asociere, neatribuite unei firme').closest('a')).toBeNull()
    // The sentence says the API's own share of the `joint` group: nothing is divided on the page.
    expect(within(band).getByText(/63,5% din valoarea contractelor din 2025 a fost câștigată de firme în asociere\./u)).toBeInTheDocument()
    const api = await import('../../api/procurement-analytics-api')
    // One request, of the API's current build; no cutoff and no concentration is read while the direct view is closed.
    expect(vi.mocked(api.readRanking)).toHaveBeenCalledWith(expect.objectContaining({ grain: 'contract', recordKind: 'contract_award' }), 'supplier', 10, 'value', null, expect.anything(), null)
    expect(vi.mocked(api.readAnalyticsCutoff)).not.toHaveBeenCalled()
    expect(vi.mocked(api.readConcentration)).not.toHaveBeenCalled()
  })

  it('shows the direct sellers when the address asks for them', async () => {
    render(page({ firme: 'directe' }))
    expect(screen.getByRole('link', { name: /Selgros Cash & Carry SRL/ }).getAttribute('href')).toBe('/procurement/suppliers/11805367')
    const band = document.getElementById('cine-vinde') as HTMLElement
    await waitFor(() => expect(within(band).getByText(/Primele 5 firme: 2,7% din valoarea achizițiilor directe din 2025/u)).toBeInTheDocument())
    // Direct purchases' supplier figures are pinned to the cutoff's build and disclosure publication (D6).
    const api = await import('../../api/procurement-analytics-api')
    expect(vi.mocked(api.readConcentration)).toHaveBeenCalledWith(expect.objectContaining({ grain: 'direct_acquisition' }), 'value', 'd1', expect.anything(), 'k1')
  })

  it('draws how it is bought: each year’s served procedure shares, and the value bands as counted', async () => {
    render(page())
    const band = document.getElementById('cum') as HTMLElement
    await waitFor(() => expect(within(band).getByText(/72,2% din contractele din 2025 au fost atribuite prin licitație deschisă, 6,9% prin negociere fără anunț prealabil\./u)).toBeInTheDocument())
    await waitFor(() => expect(within(band).getByText('sub 1.000 lei')).toBeInTheDocument())
    const link = within(band).getByText('sub 1.000 lei').closest('a') as HTMLElement
    expect(link.getAttribute('href')).toBe('/procurement/analytics')
    // Exactly the purchases the band counts: both bounds, the upper a ban short of the next band's floor.
    expect(JSON.parse(link.getAttribute('data-search') ?? '{}')).toMatchObject({ perioada: 2025, dupa: 'inregistrari' })
    expect(link.getAttribute('data-search')).toContain('999.99')
  })

  it('draws the direct purchases’ months through the cutoff, and names the year’s largest', async () => {
    render(page())
    const band = document.getElementById('in-timp') as HTMLElement
    await waitFor(() => expect(within(band).getByText(/Luna cu cele mai mari achiziții directe din 2025: decembrie 2025, 2,4\smld\.\slei\./u)).toBeInTheDocument())
    fireEvent.click(within(band).getByRole('button', { name: 'Despre aceste cifre' }))
    expect(await screen.findByText('Ne oprim la ultima lună încheiată care are cel puțin jumătate din înregistrările unei luni obișnuite. Decembrie intră abia când avem tot anul. Se mai pot adăuga înregistrări.')).toBeInTheDocument()
  })

  it('fails a chart in its own band, with a retry, and leaves its figure out of the hero', async () => {
    const api = await import('../../api/procurement-home-trends-api')
    vi.mocked(api.fetchProcurementHomeTrends).mockRejectedValueOnce(new Error('down'))
    render(page())
    const band = document.getElementById('cum') as HTMLElement
    // Each chart of the band says it failed, with its retry.
    await waitFor(() => expect(within(band).getAllByRole('button', { name: 'Încearcă din nou' })).toHaveLength(2))
    expect(screen.queryByRole('link', { name: /sub 1\.000 de lei/u })).toBeNull()
    // The server's bands stand.
    expect(within(document.getElementById('mari') as HTMLElement).getByRole('link', { name: /Autostrăzii Brașov/ })).toBeInTheDocument()
  })

  it('mounts on the page’s own words when a client-side navigation has nothing read yet', () => {
    const html = renderToStaticMarkup(page({}, { year: 2025 }))
    expect(html).toContain('Ce cumpără statul')
    // What the page knows before its reads: the figures' terms, every band's head.
    expect(html).toContain('Contracte atribuite, 2025')
    expect(html).toContain('Cât cumpără județul tău')
    expect(html).toContain('Cum se cumpără')
    expect(html).toContain('Ce iese în evidență în 2025')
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
    for (const id of ['judete', 'ce', 'mari', 'cine-cumpara', 'cine-vinde', 'cum', 'in-timp', 'recente']) expect(html).toContain(`id="${id}"`)
  })
})
