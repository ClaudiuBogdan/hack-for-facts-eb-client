import { mockIsIntersecting } from 'react-intersection-observer/test-utils'
import { expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import { reloadForFreshCode } from '@/lib/chunk-recovery'
import type { StatisticsHubCountyLayer } from '@/schemas/statistics'
import { countyShapesQueryOptions } from '../../hooks/use-county-shapes'
import { CountyMapFrame } from './county-map-frame'

vi.mock('@/lib/chunk-recovery', () => ({
  quietImport: vi.fn().mockRejectedValue(new Error('Chunk unavailable')),
  reloadForFreshCode: vi.fn(() => true),
}))

const layer: StatisticsHubCountyLayer = {
  code: 'TEST', period: '2025', unit: 'years', unitLabel: 'Ani', national: 70, missingCounties: ['IF'],
  values: [{ code: 'CJ', name: 'Cluj', value: 73 }],
}
const props = { layer, legend: 'Test', selection: { colors: new Map(), canAdd: true, onToggle: vi.fn() } }

it('keeps the same box when the layer has no county values', () => {
  const { container, rerender } = render(<CountyMapFrame {...props} />)
  const box = container.querySelector('[class~="aspect-[640/454]"]')!
  rerender(<CountyMapFrame {...props} layer={{ ...layer, values: [] }} />)
  expect(box).toContainElement(screen.getByText('INS nu a publicat încă valorile pe județe pentru 2025.'))
})

it.each(['drawing chunk', 'geometry'] as const)('keeps the reserved box, national figure and legend when the %s fails', async (failure) => {
  const queryClient = createTestQueryClient()
  // Isolate each load: supply warm shapes for the chunk failure and a loaded drawing for the geometry failure.
  if (failure === 'drawing chunk') queryClient.setQueryData(countyShapesQueryOptions().queryKey, { height: 454, counties: [] })
  const { container } = render(
    <CountyMapFrame {...props} loadedDrawing={failure === 'geometry' ? () => null : undefined} />,
    { queryClient },
  )
  const box = container.querySelector('[class~="aspect-[640/454]"]')!
  const national = screen.getByText('România · 2025')
  const legend = screen.getByText('RO')
  mockIsIntersecting(box, true)
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent(failure === 'geometry' ? 'Conturul județelor nu s-a încărcat.' : 'Cifrele nu s-au încărcat.')
  expect(box).toContainElement(alert)
  expect(national).toBeVisible()
  expect(national.parentElement).toHaveTextContent('70')
  expect(legend).toBeVisible()
  const swatch = container.querySelector('figcaption rect[fill^="url"]')!
  const hatchId = swatch.getAttribute('fill')!.slice(5, -1)
  expect(document.getElementById(hatchId)).toBeInTheDocument()
  vi.mocked(reloadForFreshCode).mockClear()
  fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
  expect(reloadForFreshCode).toHaveBeenCalledOnce()
})
