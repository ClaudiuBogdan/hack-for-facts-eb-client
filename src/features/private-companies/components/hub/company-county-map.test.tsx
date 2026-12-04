import { Link } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ComponentProps } from 'react'
import { renderToString } from 'react-dom/server'
import { intersectionMockInstance, mockAllIsIntersecting, mockIsIntersecting } from 'react-intersection-observer/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import { countyShapesQueryOptions } from '@/features/statistics/hooks/use-county-shapes'
import type { CountyShapes } from '@/features/statistics/lib/county-shapes'
import { ROMANIA_COUNTIES } from '@/lib/territory-counties'
import { quietImport, reloadForFreshCode } from '@/lib/chunk-recovery'
import { HubCountyBand } from './hub-county-band'
import { CompanyCountyMap } from './company-county-map'

const geometry: CountyShapes = {
  height: 454,
  counties: [
    { code: 'CJ', name: 'Cluj', d: 'M100 50h20v20z', label: [120, 45.4], room: 20 },
    { code: 'B', name: 'București', d: 'M320 341h3v3z', label: [320, 340.5], room: 1 },
    { code: 'TM', name: 'Timiș', d: 'M20 200h20v20z', label: [30, 227], room: 20 },
  ],
}
const props = {
  layer: { unit: 'firms', national: 120, values: [{ code: 'CJ', value: 120 }, { code: 'B', value: 0 }] },
  legend: 'Test',
  countyLink: (code: string) => ({ judet: code, an: 2025, activitate: undefined }),
} as const

vi.mock('@tanstack/react-router', () => ({
  Link: vi.fn(({ children, to, search: _search, ...attrs }: ComponentProps<'a'> & { to: string; search: unknown }) => <a href={to} {...attrs}>{children}</a>),
}))
vi.mock('@/lib/chunk-recovery', async (original) => {
  const actual = await original<typeof import('@/lib/chunk-recovery')>()
  return { ...actual, quietImport: vi.fn(actual.quietImport), reloadForFreshCode: vi.fn(() => true) }
})
vi.mock('@/features/statistics/data/county-shapes.json', () => ({ default: { ...geometry, width: 640 } }))

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function renderBand() {
  const client = createTestQueryClient()
  client.setQueryData(countyShapesQueryOptions().queryKey, geometry)
  return render(<HubCountyBand {...props} />, { queryClient: client })
}

const map = () => screen.getByRole('group', { name: props.legend })
const county = (name: RegExp) => within(map()).getByRole('link', { name })
const reading = (link: Element) => document.getElementById(link.getAttribute('aria-describedby') ?? '')
const tap = (link: Element) => {
  fireEvent.pointerDown(link, { pointerType: 'touch' })
  return fireEvent.click(link, { detail: 1 })
}

function capturePendingLayout(container: HTMLElement) {
  const figure = within(container).getByRole('figure')
  const readout = figure.firstElementChild
  const box = figure.querySelector<HTMLDivElement>(':scope > [class~="aspect-[640/454]"]')!
  const legend = figure.querySelector('figcaption')
  const placeholder = figure.querySelector<HTMLDivElement>('.animate-pulse')!
  expect(box).toHaveClass('mt-4', 'w-full')
  expect(box.previousElementSibling).toBe(readout)
  expect(box.nextElementSibling).toBe(legend)
  const classes = box.className
  function expectLayoutAround(content: HTMLElement | SVGElement) {
    expect(box).toContainElement(content)
    expect(box.className).toBe(classes)
    expect(within(container).getByRole('figure')).toBe(figure)
    expect(figure.children[0]).toBe(readout)
    expect(figure.children[1]).toBe(box)
    expect(figure.children[2]).toBe(legend)
  }
  return { placeholder, expectLayoutAround }
}

it('hydrates the reserved box and starts the shared drawing only when it comes within one screen', async () => {
  const client = createTestQueryClient()
  const tree = <CompanyCountyMap {...props} />
  const container = document.createElement('div')
  document.body.append(container)
  vi.stubGlobal('window', undefined)
  try {
    container.innerHTML = renderToString(<QueryClientProvider client={client}>{tree}</QueryClientProvider>)
  } finally {
    vi.unstubAllGlobals()
  }
  const { placeholder, expectLayoutAround } = capturePendingLayout(container)
  const recover = vi.fn()
  render(tree, { container, queryClient: client, hydrate: true, onRecoverableError: recover })
  expect(container).toContainElement(placeholder)
  const observer = intersectionMockInstance(placeholder)
  expect(observer.rootMargin).toBe('100% 0px')
  expect(quietImport).not.toHaveBeenCalled()
  mockIsIntersecting(placeholder, true)
  expect(observer.unobserve).toHaveBeenCalledWith(placeholder)
  mockAllIsIntersecting(false)
  const svg = await screen.findByRole('group', { name: props.legend })
  expect(svg).toHaveAttribute('viewBox', '0 0 640 454')
  expect(svg).toHaveAttribute('data-county-map')
  expect(quietImport).toHaveBeenCalledTimes(1)
  expectLayoutAround(svg)
  expect(recover).not.toHaveBeenCalled()
})

it('keeps the readout, map box and legend in place through a load error and an in-place retry', async () => {
  vi.mocked(quietImport).mockRejectedValueOnce(new Error('Geometry unavailable'))
  vi.mocked(reloadForFreshCode).mockReturnValueOnce(false)
  const { container } = render(<CompanyCountyMap {...props} />, { queryClient: createTestQueryClient() })
  const { placeholder, expectLayoutAround } = capturePendingLayout(container)
  mockIsIntersecting(placeholder, true)
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Conturul județelor nu s-a încărcat.')
  expectLayoutAround(alert)
  fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
  expect(reloadForFreshCode).toHaveBeenCalledOnce()
  expectLayoutAround(await screen.findByRole('group', { name: props.legend }))
})

it('uses the click’s native pointer type first and requires both the pin and shared active county to open on touch', () => {
  const { rerender } = renderBand()
  const national = screen.getByRole('figure').firstElementChild
  const nationalText = national?.textContent
  const cj = county(/Cluj/)
  fireEvent.pointerEnter(cj, { pointerType: 'touch' })
  expect(reading(cj)).toBeNull()
  fireEvent.pointerDown(cj, { pointerType: 'mouse' })
  const click = (pointerType: string) => fireEvent(cj, new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType }))
  expect(click('touch')).toBe(false)
  const card = reading(cj)!
  expect(card).toHaveClass('pointer-events-none')
  const open = within(card).getByRole('link', { name: /Firmele județului/ })
  expect(open).toHaveClass('pointer-events-auto')
  fireEvent.pointerDown(open, { pointerType: 'touch' })
  expect(reading(cj)).toBe(card)
  const rank = within(screen.getByRole('list')).getByRole('link', { name: /București/ })
  fireEvent.focus(rank)
  expect(reading(county(/București/))).toHaveTextContent('București')
  expect(screen.getByRole('figure').firstElementChild).toBe(national)
  expect(national?.textContent).toBe(nationalText)
  expect(reading(cj)).toBeNull()
  expect(tap(cj)).toBe(false)
  expect(tap(cj)).toBe(true)
  fireEvent.click(map())
  expect(reading(cj)).toBeNull()
  expect(click('mouse')).toBe(true)
  expect(tap(cj)).toBe(false)
  rerender(<HubCountyBand {...props} legend="Test 2" />)
  expect(screen.queryByRole('link', { name: /Firmele județului/ })).toBeNull()
})

it('paints titled county paths, a separate topmost outline and room-aware haloed codes shared with the rank', () => {
  const { container } = renderBand()
  const svg = map()
  expect(svg).toHaveClass('touch-manipulation')
  const cj = county(/Cluj/)
  const b = county(/^București: 0/u)
  const paths = [...svg.querySelectorAll('path')]
  expect(paths.map((path) => path.querySelector('title')?.textContent)).toEqual([
    cj.getAttribute('aria-label'), b.getAttribute('aria-label'), 'Timiș: fără valoare',
  ])
  const missing = paths[2]!
  expect(missing.parentElement?.tagName).toBe('g')
  const hatch = 'url(#company-county-no-data)'
  expect(svg.querySelector('pattern')).toHaveAttribute('id', 'company-county-no-data')
  expect(missing).toHaveAttribute('fill', hatch)
  expect(container.querySelector('figcaption rect')).toHaveAttribute('fill', hatch)
  expect(container.querySelector('figcaption .max-sm\\:top-4')).toBeNull()
  expect(within(svg).queryByText('B')).toBeNull()
  fireEvent.focus(b)
  const outline = svg.querySelector('path.stroke-foreground')!
  expect(paths.every((path) => path.compareDocumentPosition(outline) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
  expect(outline).toHaveAttribute('d', b.querySelector('path')?.getAttribute('d'))
  expect(outline).toHaveAttribute('stroke-width', '2')
  expect(outline).toHaveClass('pointer-events-none')
  expect(cj.querySelector('path')).toHaveClass('opacity-45')
  expect(within(svg).getByText('CJ')).toHaveClass('opacity-30')
  const step = b.querySelector('path')!.getAttribute('class')!.match(/fill-choropleth-(\d)/u)![1]
  expect(within(svg).getByText('B')).toHaveClass('font-bold', '[paint-order:stroke]', `stroke-choropleth-${step}`)
  expect(screen.getByRole('figure').querySelector('figcaption .bg-foreground')).toHaveStyle({ left: '0%' })
  fireEvent.pointerEnter(missing.parentElement!, { pointerType: 'pen' })
  expect(screen.getByText('Fără valoare')).toBeVisible()
  expect(screen.queryByRole('link', { name: /Firmele județului/ })).toBeNull()
  fireEvent.pointerLeave(missing.parentElement!, { pointerType: 'pen' })
  expect(reading(b)).toHaveTextContent('București')
})

it('measures placement after a pin or resize, using the county anchor, a 12 px gap and the horizontal clamp', () => {
  let resize: (width: number) => void = () => {}
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) {
      resize = (width) => callback([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver)
    }
    observe() {}
    disconnect() {}
  })
  let boxHeight = 7
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => boxHeight)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(200)
  renderBand()
  const cj = county(/Cluj/)
  fireEvent.focus(cj)
  // 20 px of space above the anchor. Seven pixels plus the gap just fit.
  const box = reading(cj)!
  expect(box.style.transform).toBe('translateY(calc(-100% - 12px))')
  expect(box).toHaveStyle({ left: 'clamp(0px, calc(18.75% - 7.5rem), calc(100% - 15rem))' })
  boxHeight = 9
  tap(cj)
  expect(box.style.transform).toBe('translateY(12px)')
  boxHeight = 180
  act(() => resize(320))
  const code = within(map()).getByText('CJ')
  expect(Number(code.getAttribute('font-size')) * 320 / 640).toBe(9)
  expect(box.style.transform).toBe('translateY(12px)')
  const b = county(/București/)
  fireEvent.focus(b)
  expect(reading(b)!.style.transform).toBe('translateY(calc(-100% - 12px))')
  act(() => resize(640))
  expect(Number(code.getAttribute('font-size'))).toBe(11)
  fireEvent.focus(cj)
  boxHeight = 4
  act(() => resize(500))
  expect(reading(cj)!.style.transform).toBe('translateY(calc(-100% - 12px))')
})

it('pins the rate label at either end of the legend and staggers only the long join labels on phones', () => {
  const values = ['CJ', 'B', 'TM', 'AB', 'IF', 'AR'].map((code, index) => ({ code, value: (index + 1) * 1_000_000 }))
  const band = (national: number) => <CompanyCountyMap {...props} layer={{ unit: 'per-thousand', national, values }} />
  const { container, rerender } = render(band(1))
  const legend = container.querySelector('figcaption')!
  const label = within(legend).getByText('România')
  expect(label).toHaveClass('translate-x-0')
  expect(legend.querySelector('.border-dashed')).toHaveStyle({ left: '0%' })
  expect(legend.querySelector('.max-w-lg')).toContainElement(label)
  const joins = [...legend.querySelectorAll('.tabular-nums')]
  expect(joins.map((join) => join.classList.contains('max-sm:top-4'))).toEqual([false, true, false, true])
  rerender(band(9_000_000))
  expect(label).toHaveClass('-translate-x-full')
  expect(legend.querySelector('.border-dashed')).toHaveStyle({ left: '100%' })
})

it('passes the complete county search object to both map links, including keys that clear inherited filters', () => {
  const search = { ...props.countyLink('CJ'), stare: undefined }
  const countyLink = (code: string) => code === 'CJ' ? search : props.countyLink(code)
  const client = createTestQueryClient()
  client.setQueryData(countyShapesQueryOptions().queryKey, geometry)
  render(<CompanyCountyMap {...props} countyLink={countyLink} activeCode="CJ" />, { queryClient: client })
  tap(county(/Cluj/))
  const links = vi.mocked(Link).mock.calls.map(([link]) => link).filter((link) => Object.is(link.search, search))
  expect(links.some((link) => link['aria-label']?.startsWith('Cluj:'))).toBe(true)
  expect(links.some((link) => !link['aria-label'])).toBe(true)
  expect(links.every((link) => link.to === '/companies/analytics')).toBe(true)
})

it('names one or several missing counties with the Romanian legend forms', () => {
  const withMissing = (...missing: string[]) => (
    <CompanyCountyMap {...props} layer={{
      ...props.layer, values: ROMANIA_COUNTIES.filter(({ code }) => !missing.includes(code)).map(({ code }) => ({ code, value: 0 })),
    }} />
  )
  const { rerender } = render(withMissing('CJ'))
  expect(screen.getByText('un județ fără valoare: Cluj')).toBeInTheDocument()
  rerender(withMissing('CJ', 'TM'))
  expect(screen.getByText('2 județe fără valoare: Cluj, Timiș')).toBeInTheDocument()
})
