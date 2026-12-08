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

it.each([
  ['2016-2020', '2020'],
  ['2020-2024', '2020 și 2024'],
  ['2016-2024', '2024'],
] as const)('names the derived years and labels each locality column for %s', async (pair, derivedYears) => {
  render(<MayoraltySection section="primarii" pair={pair} county="B" localities onPair={vi.fn()} onCounty={vi.fn()} />)
  expect(screen.getByText('Pentru ' + derivedYears + ' folosim „primul la voturi — ales după regula turului unic (derivat din voturi)”.')).toBeInTheDocument()
  expect(screen.queryByText('Comparația sare peste alegerile din 2020.') !== null).toBe(pair === '2016-2024')
  expect(screen.getAllByRole('option', { name: pair.replace('-', ' → ') })).toHaveLength(1)
  for (const year of derivedYears.split(' și ')) {
    expect(await screen.findByRole('columnheader', { name: 'Linia politică în ' + year + ' (rezultat derivat din voturi)' })).toBeInTheDocument()
  }
})

it('opens Fluxuri on 2020 → 2024 when the address omits the pair', async () => {
  render(<MayoraltySection section="fluxuri" pair={undefined} county={undefined} localities={false} onPair={vi.fn()} onCounty={vi.fn()} />)
  expect(screen.getByRole('combobox', { name: 'Alegerile comparate' })).toHaveDisplayValue('2020 → 2024')
  expect(await screen.findByText('Fluxuri între alegeri')).toBeInTheDocument()
})
