import type { LocalizedText } from '../../../registry/study-types'
import { CLAIMS } from '../index'

export interface MetroCoverageRow {
  readonly key: 'residents' | 'domicile' | 'employees' | 'dwellings'
  readonly measure: LocalizedText
  readonly reference: LocalizedText
  /** The 100 municipalities alone, % of Romania. */
  readonly cores: number
  /** Their listed surroundings alone, % of Romania (its own claim, not `total - cores`). */
  readonly surroundings: number
  /** The municipalities with their listed surroundings, % of Romania. */
  readonly total: number
  readonly claimId: string
}

export const METRO_COVERAGE_LEGEND = {
  cores: { ro: 'Cele 100 de municipii' },
  surroundings: { ro: 'Localitățile listate în jurul lor' },
  rest: { ro: 'Restul țării' },
} as const satisfies Record<string, LocalizedText>

function claimValue(id: string): number {
  const claim = CLAIMS.find((candidate) => candidate.id === id)
  if (!claim) throw new Error(`Missing study claim ${id}`)
  return claim.value
}

/**
 * The four measures of register claims M01 and M03, each with its own
 * reference period: they are four separate facts, never a time series.
 */
export const METRO_COVERAGE_ROWS: readonly MetroCoverageRow[] = [
  {
    key: 'residents',
    measure: { ro: 'Populația rezidentă' },
    reference: { ro: 'recensământ 2021' },
    cores: claimValue('M01.residents.cores'),
    surroundings: claimValue('M01.residents.surroundings'),
    total: claimValue('M01.residents'),
    claimId: 'M01.residents',
  },
  {
    key: 'domicile',
    measure: { ro: 'Populația după domiciliu' },
    reference: { ro: '1 ianuarie 2026' },
    cores: claimValue('M01.domicile.cores'),
    surroundings: claimValue('M01.domicile.surroundings'),
    total: claimValue('M01.domicile'),
    claimId: 'M01.domicile',
  },
  {
    key: 'employees',
    measure: { ro: 'Salariați (număr mediu)' },
    reference: { ro: 'media anului 2024' },
    cores: claimValue('M03.employees.cores'),
    surroundings: claimValue('M03.employees.surroundings'),
    total: claimValue('M03.employees'),
    claimId: 'M03.employees',
  },
  {
    key: 'dwellings',
    measure: { ro: 'Locuințe existente' },
    reference: { ro: 'sfârșitul anului 2025' },
    cores: claimValue('M03.dwellings.cores'),
    surroundings: claimValue('M03.dwellings.surroundings'),
    total: claimValue('M03.dwellings'),
    claimId: 'M03.dwellings',
  },
]
