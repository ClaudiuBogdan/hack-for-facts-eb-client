import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen } from '@/test/test-utils'
import { MayoraltySection } from './mayoralty-section'
import { compareMayoralties, type MayoraltyComparison } from '../lib/mayoralties'

const geometryImport = vi.hoisted(() => vi.fn())
vi.mock('@/components/maps/uat/uat-map-geometry', async (original) => {
  geometryImport()
  return original()
})
const served = vi.hoisted(() => ({ comparison: null as MayoraltyComparison | null }))
vi.mock('../api/elections-analytics-api', () => ({ fetchMayoralties: async () => served.comparison ?? compareMayoralties([], []) }))
afterEach(() => {
  served.comparison = null
})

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
  expect(screen.queryByText(/Cele șase linii/u)).toBeNull()
  expect(screen.getByRole('cell', { name: 'Lipsă' }).querySelector('[aria-hidden]')).toHaveClass('border-dashed')
})

it('explains a re-elected independent and a withheld ranking in the row and under the totals, without moving the counts', async () => {
  const independent = { key: 'ind', label: 'Ana Exemplu', families: ['ind'] }
  const place = { unmatched: false, county: 'B', annulled: false } as const
  served.comparison = {
    places: [
      { ...place, siruta: '179141', name: 'Sectorul 1', before: independent, after: independent, status: 'incomparable', note: 'same-independent' },
      { ...place, siruta: '179150', name: 'Sectorul 2', before: { key: 'pnl', label: 'PNL', families: ['pnl'] }, after: null, status: 'missing', annulled: true, note: 'ranking-withheld' },
    ],
    counties: new Map([['B', { kept: 0, changed: 0, incomparable: 1, missing: 1 }]]),
    totals: { kept: 0, changed: 0, incomparable: 1, missing: 1 }, unmatched: 0, issues: [],
  }
  render(<MayoraltySection section="primarii" pair="2020-2024" county="B" localities onPair={vi.fn()} onCounty={vi.fn()} />, { queryClient: createTestQueryClient() })
  expect(await screen.findByText('Necomparabil · același candidat independent, reales')).toBeInTheDocument()
  expect(screen.getByText('Lipsă · scrutin anulat · votul decisiv e în date, dar sursa nu identifică toți candidații, deci nu stabilim primul la voturi')).toBeInTheDocument()
  expect(screen.getByText('Același candidat independent, reales: 1. Rămân la „Necomparabil”: „Păstrată” urmărește familia politică, nu persoana.')).toBeInTheDocument()
  const withheld = screen.getByText('Fără clasament, pentru că la votul decisiv sursa nu identifică toți candidații: 1. Sunt numărate la „Lipsă”.')
  // The counts sit directly under the totals they explain, before the map and the table.
  const totals = screen.getByText('Necomparabil', { selector: 'dt' }).closest('dl')
  expect(totals?.querySelectorAll('dt [aria-hidden]')).toHaveLength(4)
  expect(screen.getByRole('cell', { name: /Necomparabil/u }).querySelector('[aria-hidden]')).toBeInTheDocument()
  expect(totals?.nextElementSibling).toHaveTextContent('Același candidat independent, reales: 1.')
  expect(totals?.nextElementSibling?.nextElementSibling).toBe(withheld)
})

it('translates the „Lipsă” status on its own, apart from the public-investments „Lipsă”', () => {
  const entries = (locale: 'en' | 'ro') => readFileSync(resolve(process.cwd(), `src/locales/${locale}/messages.po`), 'utf8').split('\n\n').map((block) => block.trim())
  const status = (locale: 'en' | 'ro') => entries(locale).find((block) => /^msgctxt "mayoralty status"\nmsgid "Lipsă"$/mu.test(block))
  expect(status('en')).toMatch(/mayoralty-section\.tsx[\s\S]*msgstr "Missing"$/u)
  expect(status('ro')).toMatch(/msgstr "Lipsă"$/u)
  // The public-investments value keeps its own entry, untouched.
  const shared = entries('en').find((block) => /^msgid "Lipsă"$/mu.test(block) && !block.includes('msgctxt'))
  expect(shared).toMatch(/PublicInvestmentsObjectivePage\.tsx/u)
  expect(shared).not.toMatch(/mayoralty-section\.tsx/u)
})
