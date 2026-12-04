import { intersectionMockInstance, mockIsIntersecting } from 'react-intersection-observer/test-utils'
import { expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import { UatMapSection } from './uat-map-section'

const imports = vi.hoisted(() => ({ geometry: vi.fn(), values: vi.fn(), band: vi.fn() }))
vi.mock('@/components/maps/uat/uat-map-geometry', async (original) => {
  imports.geometry()
  return original()
})
vi.mock('../../data/uat-map-values.json', async (original) => {
  imports.values()
  return original()
})
vi.mock('./uat-map-band', () => {
  imports.band()
  // The section must start both data reads even if the band hasn't asked for either.
  return { UatMapBand: () => null }
})
vi.mock('./uat-map-address', () => ({ useMapView: () => ({ series: 'populatie' }) }))

it('starts the band, geometry and values together one screen ahead', async () => {
  render(<UatMapSection />, { queryClient: createTestQueryClient() })
  const section = screen.getByRole('region', { name: 'Unde se situează localitatea ta' })
  expect(intersectionMockInstance(section).rootMargin).toBe('100% 0px')
  mockIsIntersecting(section, false)
  await vi.dynamicImportSettled()
  for (const load of Object.values(imports)) expect(load).not.toHaveBeenCalled()

  mockIsIntersecting(section, true)
  await waitFor(() => {
    for (const load of Object.values(imports)) expect(load).toHaveBeenCalledTimes(1)
  })
})
