import { QueryClientProvider } from '@tanstack/react-query'
import { renderToString } from 'react-dom/server'
import { render } from '@testing-library/react'
import { intersectionMockInstance, mockAllIsIntersecting, mockIsIntersecting } from 'react-intersection-observer/test-utils'
import { expect, it, vi } from 'vitest'
import { createTestQueryClient, screen, waitFor } from '@/test/test-utils'
import { countyShapesQueryOptions } from '../../hooks/use-county-shapes'
import { ComparisonMapBand } from './comparison-map-band'

const loads = vi.hoisted(() => ({ shapes: vi.fn(), drawing: vi.fn(), reading: vi.fn() }))
vi.mock('../../data/county-shapes.json', () => {
  loads.shapes()
  return { default: { width: 640, height: 454, counties: [{ code: 'CJ', name: 'Cluj', d: 'M0 0h30v30z', label: [10, 10], room: 20 }] } }
})
vi.mock('@/components/maps/county/county-choropleth', async (original) => {
  loads.drawing()
  return original()
})

vi.mock('@/components/maps/county/use-county-reading', async (original) => {
  loads.reading()
  return original()
})

const band = (
  <ComparisonMapBand
    label="Test"
    layer={{
      code: 'TEST',
      period: '2025',
      unit: 'years',
      unitLabel: 'Ani',
      national: 70,
      missingCounties: [],
      values: [{ code: 'CJ', name: 'Cluj', value: 73 }],
    }}
    selection={{ colors: new Map(), canAdd: true, onToggle: vi.fn() }}
    loading={false}
    stale={false}
    failed={false}
    onRetry={vi.fn()}
  />
)

it('reserves the national reading, map box and legend before loading geometry and tooltip one screen ahead', async () => {
  // Include every static import of the comparison page in the cold-load check.
  await import('../../pages/statistics-comparisons-page')
  // A warm geometry cache can precede this route even when its drawing code is still cold.
  const client = createTestQueryClient()
  client.setQueryData(countyShapesQueryOptions().queryKey, { height: 454, counties: [] })
  const cached = render(<QueryClientProvider client={client}>{band}</QueryClientProvider>)
  await vi.dynamicImportSettled()
  expect(loads.drawing).not.toHaveBeenCalled()
  expect(loads.reading).not.toHaveBeenCalled()
  cached.unmount()

  const queryClient = createTestQueryClient()
  const tree = <QueryClientProvider client={queryClient}>{band}</QueryClientProvider>
  const container = document.createElement('div')
  document.body.append(container)
  vi.stubGlobal('window', undefined)
  try {
    container.innerHTML = renderToString(tree)
  } finally {
    vi.unstubAllGlobals()
  }
  const figure = container.querySelector('figure')
  render(tree, { container, hydrate: true })
  expect(screen.getByRole('figure')).toBe(figure)
  const box = container.querySelector('[class~="aspect-[640/454]"]')!
  const national = screen.getByText('România · 2025')
  expect(screen.getByText('RO')).toBeInTheDocument()
  expect(intersectionMockInstance(box).rootMargin).toBe('100% 0px')
  mockIsIntersecting(box, false)
  await vi.dynamicImportSettled()
  for (const load of Object.values(loads)) expect(load).not.toHaveBeenCalled()
  mockIsIntersecting(box, true)
  // Scroll away in the same turn, before the drawing import can resolve.
  mockAllIsIntersecting(false)
  await waitFor(() => expect(screen.getByRole('checkbox', { name: /Cluj/ })).toBeVisible())
  expect(box).toContainElement(screen.getByRole('checkbox', { name: /Cluj/ }))
  expect(screen.getByText('România · 2025')).toBe(national)
  for (const load of Object.values(loads)) expect(load).toHaveBeenCalledTimes(1)
  expect(container.querySelector('svg[role="group"]')).toHaveAttribute('viewBox', '0 0 640 454')
})
