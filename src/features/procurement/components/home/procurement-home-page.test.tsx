import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ProcurementHomeSearch } from '@/schemas/procurement-home'
import { READER_CATEGORIES, UNKNOWN_CATEGORY } from '../../lib/home-categories'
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
/** The page's address: its language. */
const address = vi.hoisted(() => ({ locale: 'ro' }))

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
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: address.locale } }]),
  useLocation: () => ({ hash: '' }),
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
}))

vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({ searchEntitiesLive: vi.fn() }))
vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: () => ({ data: undefined, isError: false, refetch: vi.fn() }) }))
// The map's shapes: the fixture's three counties, a square each.
vi.mock('@/features/statistics/hooks/use-county-shapes', async (importOriginal) => {
  const { countyShapes } = await import('@/features/statistics/lib/county-map')
  const square = (x: number) => [[[x, 45], [x + 1, 45], [x + 1, 46], [x, 46], [x, 45]]]
  const data = countyShapes(['B', 'CJ', 'GR'].map((mnemonic, index) => ({ type: 'Feature', properties: { name: mnemonic, mnemonic }, geometry: { type: 'Polygon', coordinates: square(24 + index) } })))
  return { ...(await importOriginal<typeof import('@/features/statistics/hooks/use-county-shapes')>()), useCountyShapes: () => ({ data, isError: false, refetch: vi.fn() }) }
})
// What the browser reads never arrives here unless a test says so.
vi.mock('../../api/procurement-home-api', () => ({
  fetchProcurementHomeNational: vi.fn(() => new Promise(() => undefined)),
  fetchProcurementHomeCategories: vi.fn(() => new Promise(() => undefined)),
  fetchProcurementHomeMarks: vi.fn(() => new Promise(() => undefined)),
  fetchProcurementHomeAwards: vi.fn(() => new Promise(() => undefined)),
}))
// The charts' reads (browser only): answered at once.
vi.mock('../../api/procurement-home-trends-api', () => ({
  fetchProcurementHomeTrends: vi.fn(async () => trendsRead()),
}))
vi.mock('../../api/procurement-analytics-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/procurement-analytics-api')>()),
  readRanking: vi.fn(async () => sellersRanking()),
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
  beforeEach(() => {
    navigate.mockClear()
    address.locale = 'ro'
  })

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
    expect(links.map((link) => link.textContent)).toEqual(['Pe județe', 'Ce se cumpără', 'Cine cumpără, cine vinde', 'Contracte mari', 'Cum', 'În timp', 'Cum citești'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['#judete', '#ce', '#cine', '#mari', '#cum', '#in-timp', '#despre'])
    expect(links.every((link) => link.querySelector('svg'))).toBe(true)
    // The bands' heads carry their titles alone: no running number over them.
    expect(screen.queryByText(/^0\d \/ /)).toBeNull()
    // The figures come before the map, and the bands follow the bar's order.
    const ids = [...document.querySelectorAll('section[id]')].map((band) => band.id)
    expect(ids).toEqual(['judete', 'ce', 'cine', 'mari', 'cum', 'in-timp', 'despre'])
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

  it('says a county’s whole unit on its card, and the short one in the legend and the list', () => {
    render(page())
    const band = document.getElementById('judete') as HTMLElement
    const map = within(band).getByRole('group', { name: 'Achiziții directe pe locuitor, 2025, după județul instituției' })
    fireEvent.pointerEnter(within(map).getByRole('link', { name: /București/u }), { pointerType: 'mouse' })
    expect(band.querySelector('[data-county-tooltip]')).toHaveTextContent(/[\d.]+ lei pe locuitor în 2025/u)
    expect(band.querySelector('[data-legend="colour"]')).toHaveTextContent(/după județul instituției · lei(?! pe)/u)
    expect(within(band).getAllByRole('list').some((list) => list.textContent?.includes('lei pe locuitor'))).toBe(false)
  })

  it('ranks the contracts’ buyers beside their winners, each at its served share, each to its own page', async () => {
    render(page())
    const buyers = document.getElementById('cine-cumpara') as HTMLElement
    const first = within(buyers).getByRole('link', { name: /Compania Națională de Investiții Rutiere/ })
    expect(first.getAttribute('href')).toBe('/procurement/institutions/36727850')
    expect(JSON.parse(first.getAttribute('data-search') ?? '{}')).toEqual({ year: 2025 })
    // As the figure of the hero says it: no decimal from a tenth up.
    expect(within(first.closest('li')!).getByText('12%')).toBeInTheDocument()
    expect(JSON.parse(within(buyers).getByRole('link', { name: 'Toate instituțiile' }).getAttribute('data-search') ?? '{}')).toMatchObject({ tip: 'contracte', perioada: 2025 })
    const sellers = document.getElementById('cine-vinde') as HTMLElement
    await waitFor(() => expect(within(sellers).getByRole('link', { name: /Porr Construct SRL/ }).getAttribute('href')).toBe('/procurement/suppliers/14273221'))
    // What no firm holds is a sentence at the API's own share: no row among the firms, nothing divided here.
    expect(within(sellers).getByText(/Alte 64% din valoare au fost câștigate de firme în asociere/u)).toBeInTheDocument()
    expect(within(sellers).getByText('Furnizori nenumiți: 2,4% din valoare.')).toBeInTheDocument()
    expect(within(sellers).queryByText('Contracte în asociere, neatribuite unei firme')).toBeNull()
    const api = await import('../../api/procurement-analytics-api')
    // One request, of the API's current build.
    expect(vi.mocked(api.readRanking)).toHaveBeenCalledWith(expect.objectContaining({ grain: 'contract', recordKind: 'contract_award' }), 'supplier', 10, 'value', null, expect.anything(), null)
  })

  it('shows both sides of the direct purchases when the address asks for them', () => {
    render(page({ cine: 'directe' }))
    const buyers = document.getElementById('cine-cumpara') as HTMLElement
    expect(within(buyers).getByRole('link', { name: /Regia Națională a Pădurilor Romsilva/ }).getAttribute('href')).toBe('/procurement/institutions/1590120')
    const sellers = document.getElementById('cine-vinde') as HTMLElement
    expect(within(sellers).getByRole('link', { name: /Selgros Cash & Carry SRL/ }).getAttribute('href')).toBe('/procurement/suppliers/11805367')
    expect(within(sellers).queryByText(/în asociere/u)).toBeNull()
  })

  it('says nothing of value where a side is ranked by number, and keeps the mark for the side still in lei', async () => {
    const base = nationalRead()
    render(page({}, { ...INITIAL, national: nationalRead({ buyers: { ...base.buyers, contract: { ...base.buyers.contract, rankedBy: 'count' } } }) }))
    const band = document.getElementById('cine') as HTMLElement
    await waitFor(() => expect(within(band).getByRole('link', { name: /Porr Construct SRL/ })).toBeInTheDocument())
    expect(within(band).getByText('Primii zece de fiecare parte, în 2025.')).toBeInTheDocument()
    expect(within(band).queryByText(/după valoarea/u)).toBeNull()
    expect(within(band).getByRole('button', { name: /provizoriu/u })).toBeInTheDocument()
  })

  it('names no withheld seller, and says a ranking the API does not serve as that', () => {
    const base = nationalRead()
    const rows = [{ ...base.directSellers!.rows[0]!, key: '14837428', label: 'Nume Ascuns', displayKind: 'natural_person', displayName: null }]
    const { unmount } = render(page({ cine: 'directe' }, { ...INITIAL, national: nationalRead({ directSellers: { rankedBy: 'value', rows } }) }))
    const sellers = () => document.getElementById('cine-vinde') as HTMLElement
    expect(sellers().innerHTML).not.toContain('Nume Ascuns')
    expect(sellers().innerHTML).not.toContain('14837428')
    unmount()
    render(page({ cine: 'directe' }, { ...INITIAL, national: nationalRead({ directSellers: null }) }))
    expect(within(sellers()).queryByRole('list')).toBeNull()
    expect(sellers().textContent).toContain('Toate firmele')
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
    // Provisional, said at the band's head, beside the largest value.
    expect(within(band).getByText(/Cel mai mare din 2025: 6,6\smld\.\slei\./u)).toBeInTheDocument()
    expect(within(band).getAllByRole('button', { name: /provizoriu/u }).length).toBeGreaterThan(0)
    const all = within(band).getByRole('link', { name: 'Toate contractele din 2025' })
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
    // Nothing is said of a largest, here or in the hero.
    expect(within(band).getByRole('heading', { level: 2 })).toHaveTextContent('Cele mai noi contracte')
    expect(within(band).queryByText(/Cel mai mare/u)).toBeNull()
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

  it('draws the year’s largest contracts, every mark a link in its list', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeMarks).mockResolvedValueOnce({
      total: 96_123,
      rows: [1, 2, 3].map((rank) => ({ id: `ca-${rank}`, day: `2025-0${rank}-10`, title: `Contractul ${rank}`, amount: rank * 1_000_000_000, ...(rank === 1 ? { unlinked: true as const } : {}) })),
    })
    render(page())
    const band = document.getElementById('mari') as HTMLElement
    expect(await within(band).findByRole('img', { name: 'Cele mai mari din 2025, după dată și valoare: 3 contracte din 96.123' })).toBeInTheDocument()
    fireEvent.click(within(band).getByRole('button', { name: 'Arată toate cele 3 din desen' }))
    expect(within(band).getByRole('link', { name: /Contractul 3/ }).getAttribute('href')).toBe('/procurement/contract-awards/ca-3')
    // One whose published record is not there now: named, its page not linked, in the list or in the drawing.
    expect(within(band).getByText('Contractul 1')).toBeInTheDocument()
    expect(band.querySelector('a[href="/procurement/contract-awards/ca-1"]')).toBeNull()
  })

  it('keeps the list where the year has no drawing, and offers a failed one again', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeMarks).mockResolvedValueOnce(null)
    const { unmount } = render(page())
    const band = () => document.getElementById('mari') as HTMLElement
    await waitFor(() => expect(band().querySelector('.animate-pulse')).toBeNull())
    expect(within(band()).queryByRole('img')).toBeNull()
    expect(within(band()).getByRole('link', { name: /Porr Construct SRL/ })).toBeInTheDocument()
    unmount()
    vi.mocked(api.fetchProcurementHomeMarks).mockRejectedValueOnce(new Error('down'))
    render(page())
    expect(await within(band()).findByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument()
    expect(within(band()).getByRole('link', { name: /Porr Construct SRL/ })).toBeInTheDocument()
  })

  it('reads the newest month’s largest contracts when the address asks, and not the year’s drawing', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeAwards).mockClear()
    vi.mocked(api.fetchProcurementHomeMarks).mockClear()
    vi.mocked(api.fetchProcurementHomeAwards).mockResolvedValueOnce(homeAwards())
    render(page({ mari: 'luna' }))
    const band = document.getElementById('mari') as HTMLElement
    await waitFor(() => expect(within(band).getByRole('link', { name: /Porr Construct SRL/ })).toBeInTheDocument())
    expect(vi.mocked(api.fetchProcurementHomeAwards)).toHaveBeenCalledWith({ from: '2026-05', to: '2026-05' }, 6, expect.anything())
    // The month is still filling: its largest is the largest so far.
    expect(within(band).getByText(/Cel mai mare publicat până acum din mai 2026: 6,6\smld\.\slei\./u)).toBeInTheDocument()
    expect(JSON.parse(within(band).getByRole('link', { name: 'Toate contractele din mai 2026' }).getAttribute('data-search') ?? '{}')).toEqual({ tip: 'contracte', perioada: '2026-05..2026-05', dupa: 'inregistrari' })
    expect(vi.mocked(api.fetchProcurementHomeMarks)).not.toHaveBeenCalled()
  })

  it('offers the month’s read again when the national read, which says the month, fails', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeMarks).mockClear()
    vi.mocked(api.fetchProcurementHomeNational).mockRejectedValueOnce(new Error('down'))
    render(page({ mari: 'luna' }, { ...INITIAL, national: undefined }))
    const band = document.getElementById('mari') as HTMLElement
    expect(await within(band).findByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument()
    // Not the year's contracts under another name, nor their drawing.
    expect(within(band).queryByRole('link', { name: /Porr Construct SRL/ })).toBeNull()
    expect(vi.mocked(api.fetchProcurementHomeMarks)).not.toHaveBeenCalled()
  })

  it('stays with the year where no month has enough data', async () => {
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeAwards).mockClear()
    render(page({ mari: 'luna' }, { ...INITIAL, national: nationalRead({ cutoff: { contract: null, direct: '2026-05' } }) }))
    const band = document.getElementById('mari') as HTMLElement
    expect(within(band).queryByRole('radio')).toBeNull()
    expect(within(band).getByRole('link', { name: 'Toate contractele din 2025' })).toBeInTheDocument()
    expect(vi.mocked(api.fetchProcurementHomeAwards)).not.toHaveBeenCalled()
  })

  it('writes each choice to the URL, leaving the default out', () => {
    render(page())
    const what = document.getElementById('ce') as HTMLElement
    fireEvent.click(within(what).getByRole('radio', { name: 'Achiziții directe' }))
    expect(navigatedSearch()).toEqual({ bani: 'directe' })
    const parties = document.getElementById('cine') as HTMLElement
    fireEvent.click(within(parties).getByRole('radio', { name: 'Achiziții directe' }))
    expect(navigatedSearch()).toEqual({ cine: 'directe' })
    const largest = document.getElementById('mari') as HTMLElement
    fireEvent.click(within(largest).getByRole('radio', { name: 'mai 2026' }))
    expect(navigatedSearch()).toEqual({ mari: 'luna' })
  })

  it('drops a choice from the URL when it is the default again', () => {
    render(page({ bani: 'directe' }))
    const what = document.getElementById('ce') as HTMLElement
    fireEvent.click(within(what).getByRole('radio', { name: 'Contracte' }))
    expect(navigatedSearch({ bani: 'directe' })).toEqual({ bani: undefined })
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

  it('says with the value bands that the legal thresholds differ, once, behind the marker', async () => {
    render(page())
    const band = document.getElementById('cum') as HTMLElement
    await waitFor(() => expect(within(band).getByText('peste 270.000 lei')).toBeInTheDocument())
    fireEvent.click(within(band).getByRole('button', { name: 'Despre aceste cifre' }))
    expect(
      await screen.findByText(
        'Achizițiile directe sunt cumpărături făcute fără licitație, sub pragurile legii, care diferă după tip și an și sunt mai mari la lucrări. Valori fără TVA; sunt numărate achizițiile care au o valoare publicată.',
      ),
    ).toBeInTheDocument()
    expect(within(band).queryByText(/pragurile legii/u)).toBeNull()
  })

  it('draws the direct purchases’ months through the cutoff, and names the year’s largest', async () => {
    render(page())
    const band = document.getElementById('in-timp') as HTMLElement
    await waitFor(() => expect(within(band).getByText(/Luna cu cele mai mari achiziții directe din 2025: decembrie 2025, 2,4\smld\.\slei\./u)).toBeInTheDocument())
    // The year in progress prints no total, and the note under the grid says why.
    expect(within(band).getByText('* an incomplet, fără total')).toBeInTheDocument()
    fireEvent.click(within(band).getByRole('button', { name: 'Despre aceste cifre' }))
    expect(await screen.findByText('Ne oprim la ultima lună încheiată care are cel puțin jumătate din înregistrările unei luni obișnuite. Decembrie intră abia când avem tot anul. Se mai pot adăuga înregistrări.')).toBeInTheDocument()
  })

  it('is one tab stop for the months: the arrows go to the month beside and to the same month of the other year, the tooltip with them', async () => {
    const api = await import('../../api/procurement-home-trends-api')
    const read = trendsRead()
    vi.mocked(api.fetchProcurementHomeTrends).mockResolvedValueOnce({ ...read, months: [{ month: '2025-05', count: 100, value: 1_000_000_000 }, ...read.months] })
    render(page())
    const band = document.getElementById('in-timp') as HTMLElement
    const month = (name: string) => within(band).getByRole('button', { name: new RegExp(`^${name}:`, 'u') })
    await waitFor(() => expect(month('mai 2025')).toBeInTheDocument())
    const stops = () => [...band.querySelectorAll('figure button')].filter((mark) => (mark as HTMLElement).tabIndex === 0)
    // It starts on the largest month, and stays where the reader left it.
    expect(stops()).toEqual([month('decembrie 2025')])
    act(() => month('decembrie 2025').focus())
    const go = (key: string, to: string, value: RegExp) => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key })
      expect(document.activeElement).toBe(month(to))
      expect(stops()).toEqual([month(to)])
      expect(within(band).getByRole('tooltip')).toHaveTextContent(value)
    }
    go('ArrowLeft', 'noiembrie 2025', /1,5\smld\.\slei.*noiembrie 2025/u)
    go('ArrowLeft', 'mai 2025', /1,0\smld\.\slei.*mai 2025/u)
    go('ArrowDown', 'mai 2026', /1,3\smld\.\slei.*mai 2026/u)
    go('ArrowUp', 'mai 2025', /mai 2025/u)
    // Nothing above the first year: the key is the page's.
    expect(fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowUp' })).toBe(true)
    // With Alt, Ctrl or ⌘ the arrow is the browser's (Alt and ← goes back).
    for (const held of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) expect(fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowRight', ...held })).toBe(true)
    expect(document.activeElement).toBe(month('mai 2025'))
  })

  it('names on a phone the categories its tiles are too small to name: five, then all of them', () => {
    const rows = READER_CATEGORIES.slice(0, 7).map((category, index) => ({ category, value: (10 - index) * 1_000_000_000, count: 10, share: (10 - index) / 100 }))
    render(page({}, { ...INITIAL, categories: categoriesRead({ contract: [...rows, { category: UNKNOWN_CATEGORY, value: 0, count: 1, share: 0 }] }) }))
    const band = document.getElementById('ce') as HTMLElement
    const list = within(band).getByRole('list', { name: 'Valoarea contractelor din 2025, pe categorii' })
    // A phone's only: a wide screen's tiles name themselves.
    expect(list.closest('.sm\\:hidden')).not.toBeNull()
    expect(within(list).getAllByRole('listitem')).toHaveLength(5)
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(/Drumuri, poduri și autostrăzi\s*10,0%\s*10,0\smld\.\slei/u)
    const more = within(band).getByRole('button', { name: 'Arată toate cele 7 categorii' })
    // The way into the analysis has an arrow; the button that opens rows here has none.
    expect(within(band).getByRole('link', { name: 'Toate categoriile, pe coduri CPV' }).querySelector('svg')).not.toBeNull()
    expect(more.querySelector('svg')).toBeNull()
    fireEvent.click(more)
    expect(within(list).getAllByRole('listitem')).toHaveLength(7)
  })

  it('explains its words once, at its end, with the three ways into the analysis', () => {
    render(page())
    const band = document.getElementById('despre') as HTMLElement
    expect(within(band).getByText('Acord-cadru')).toBeInTheDocument()
    // The number of suppliers holds the unnamed ones as one: never called a number of firms.
    expect(within(band).getByText('Furnizorii fără nume sau cod afișat sunt numărați împreună, ca unul singur. Achizițiile fără furnizor în date nu intră în acest număr.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Furnizori la achiziții directe')).toBeInTheDocument()
    const ways = within(within(band).getByRole('navigation', { name: 'Mai departe' })).getAllByRole('link')
    expect(ways.map((way) => JSON.parse(way.getAttribute('data-search') ?? '{}'))).toEqual([
      { tip: 'contracte', perioada: 2025, dupa: 'inregistrari' },
      { tip: 'acorduri', perioada: 2025, dupa: 'inregistrari' },
      {},
    ])
    expect(ways[1]).toHaveTextContent('88.105 acorduri-cadru din 2025')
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

describe('ProcurementHomePage in English', () => {
  afterEach(() => (address.locale = 'ro'))

  it('keeps the language on every link into procurement', async () => {
    address.locale = 'en'
    const api = await import('../../api/procurement-home-api')
    vi.mocked(api.fetchProcurementHomeMarks).mockResolvedValueOnce({ total: 3, rows: [1, 2].map((rank) => ({ id: `ca-${rank}`, day: `2025-0${rank}-10`, title: `Contractul ${rank}`, amount: rank * 1_000_000_000 })) })
    render(page())
    await waitFor(() => expect(document.querySelectorAll('main .animate-pulse, section .animate-pulse')).toHaveLength(0))
    const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href^="/procurement"]')]
    expect(links.length).toBeGreaterThan(20)
    const bare = links.filter((link) => (JSON.parse(link.dataset.search ?? '{}') as { readonly lang?: string }).lang !== 'en')
    expect(bare.map((link) => `${link.getAttribute('href')} ${link.textContent}`)).toEqual([])
  })
})

describe('ProcurementHomePage without the national read', () => {
  it('keeps the categories, and every band’s anchor', () => {
    const html = renderToStaticMarkup(page({}, { year: 2025, categories: categoriesRead() }))
    expect(html).toContain('La drumuri, poduri și autostrăzi a mers 37%')
    for (const id of ['judete', 'ce', 'cine', 'cine-cumpara', 'cine-vinde', 'mari', 'cum', 'in-timp', 'despre']) expect(html).toContain(`id="${id}"`)
  })
})
