import { expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen } from '@/test/test-utils'
import { MayoraltySection } from './mayoralty-section'
import { compareMayoralties } from '../lib/mayoralties'

const geometryImport = vi.hoisted(() => vi.fn())
vi.mock('@/components/maps/uat/uat-map-geometry', async (original) => {
  geometryImport()
  return original()
})
vi.mock('../api/elections-analytics-api', () => ({ fetchMayoralties: async () => compareMayoralties([], []) }))

it('imports UAT geometry only when a county is shown in locality mode', async () => {
  const props = { section: 'primarii', county: 'CJ', pair: '2016-2024', onPair: vi.fn(), onCounty: vi.fn() } as const
  const { rerender } = render(<MayoraltySection {...props} localities={false} />, { queryClient: createTestQueryClient() })
  await screen.findByRole('button', { name: 'Localități' })
  await vi.dynamicImportSettled()
  expect(geometryImport).not.toHaveBeenCalled()

  rerender(<MayoraltySection {...props} localities />)
  await screen.findByRole('img', { name: /Primăriile din Cluj/u })
  expect(geometryImport).toHaveBeenCalledTimes(1)
})
