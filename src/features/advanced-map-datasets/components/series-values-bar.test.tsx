import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import type { GridFilters } from '../hooks/use-visible-rows'
import { SeriesValuesBar } from './series-values-bar'

const FILTERS: GridFilters = { query: '', county: '', filledOnly: false }

function renderBar(overrides: Partial<Parameters<typeof SeriesValuesBar>[0]> = {}) {
  const props = {
    view: 'table' as const,
    filters: FILTERS,
    counties: ['Alba', 'Iași'],
    filledCount: 12,
    invalidCount: 0,
    onView: vi.fn(),
    onFilters: vi.fn(),
    onJumpToInvalid: vi.fn(),
    ...overrides,
  }
  return { props, ...render(<SeriesValuesBar {...props} />) }
}

/** The bar's controls in DOM order (the keyboard's order), those a hidden copy holds left out. */
function controlsShown(container: HTMLElement, hiddenClass: string): readonly string[] {
  const named = (element: Element) => {
    const label = element.getAttribute('aria-label') ?? element.closest('label')?.textContent ?? element.textContent ?? ''
    if (/^Table$|^Map$/.test(label)) return label
    if (/^Only filled/.test(label)) return 'Only filled'
    if (/^Search/.test(label)) return 'Search'
    if (label === 'County') return 'County'
    return label
  }
  return [...container.querySelectorAll('button, input, select, [role="switch"]')]
    .filter((element) => element.getAttribute('aria-hidden') !== 'true' && !(element.tagName === 'INPUT' && element.getAttribute('type') === 'checkbox'))
    .filter((element) => !element.closest(`[class~="${hiddenClass}"]`))
    .map(named)
}

describe('SeriesValuesBar', () => {
  it('Tab order in the values bar is the visual order at both widths', () => {
    const { container } = renderBar()
    // Wide screens: the phone's copy of the switch (md:hidden) is not displayed.
    expect(controlsShown(container, 'md:hidden')).toEqual(['Table', 'Map', 'Search', 'County', 'Only filled'])
    // Phones: the wide screens' copy (hidden md:flex) is not displayed.
    expect(controlsShown(container, 'hidden')).toEqual(['Table', 'Map', 'Only filled', 'Search', 'County'])
    // The order is the DOM's, never a CSS `order-*` utility.
    for (const element of container.querySelectorAll('[class]')) expect(element.getAttribute('class')).not.toMatch(/(^|\s|:)order-/)
  })

  it('the county select has a name', () => {
    renderBar()
    expect(screen.getByRole('combobox', { name: 'County' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'All counties' })).toBeInTheDocument()
  })

  it('each „Only filled” switch has its name', () => {
    renderBar()
    expect(screen.getAllByRole('switch', { name: 'Only filled' })).toHaveLength(2)
  })

  it('both „Only filled” switches show one state and change it', () => {
    const { props } = renderBar({ filters: { ...FILTERS, filledOnly: true } })
    const switches = screen.getAllByRole('switch', { name: /Only filled/ })
    expect(switches).toHaveLength(2)
    for (const element of switches) expect(element).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(switches[1])
    expect(props.onFilters).toHaveBeenCalledWith({ filledOnly: false })
  })

  it('the view switch says which view is on; filters pass up as patches', () => {
    const { props } = renderBar()
    expect(screen.getByRole('button', { name: 'Table' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Map' }))
    expect(props.onView).toHaveBeenCalledWith('map')
    fireEvent.change(screen.getByRole('searchbox', { name: /Search/ }), { target: { value: 'Vic' } })
    expect(props.onFilters).toHaveBeenCalledWith({ query: 'Vic' })
    fireEvent.change(screen.getByRole('combobox', { name: 'County' }), { target: { value: 'Iași' } })
    expect(props.onFilters).toHaveBeenCalledWith({ county: 'Iași' })
  })

  it('counts the values that are not numbers and leads to the first', () => {
    const { props } = renderBar({ invalidCount: 2 })
    fireEvent.click(screen.getByRole('button', { name: /2 values are not numbers · show me/ }))
    expect(props.onJumpToInvalid).toHaveBeenCalled()
  })

  it('on the map view, offers no search or county', () => {
    renderBar({ view: 'map' })
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })
})
