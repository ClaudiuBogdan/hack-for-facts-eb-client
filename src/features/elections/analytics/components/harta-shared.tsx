import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import type { CountyShapes } from '@/features/statistics/lib/county-shapes'
import { countyNameRo } from '@/lib/territory-counties'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { SHADE_SWATCHES } from '../lib/map-shades'
import { equalSteps } from '../lib/party-map'

/** The county maps' shared helpers: the Hartă view's and the Referendumuri view's. */

const pending = <div className="h-64 animate-pulse bg-muted/30" aria-hidden="true" />

/** Shares in five equal steps between the lowest and the highest place: the legend says what each spans. */
export function shareSteps(values: readonly number[], pct: (value: number) => string) {
  const edges = equalSteps(values)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const bounds = [lo, ...edges, hi]
  return {
    edges,
    legend: hi === lo ? [{ swatch: SHADE_SWATCHES[4], text: pct(lo) }] : SHADE_SWATCHES.map((swatch, index) => ({ swatch, text: t`${pct(bounds[index] ?? lo)} – ${pct(bounds[index + 1] ?? hi)}` })),
  }
}

type Query = { readonly status: 'pending' | 'error' | 'success'; readonly refetch: () => unknown }

/** A failed read says so with a retry, never an empty map; a pending one holds the map's place. */
export function stateOf(queries: readonly Query[], failure: string): ReactNode | null {
  const failed = queries.find((query) => query.status === 'error')
  if (failed) return <ElectionsLoadError onRetry={() => void failed.refetch()}>{failure}</ElectionsLoadError>
  if (queries.some((query) => query.status === 'pending')) return pending
  return null
}

export const countyName = (code: string) => (code === 'B' ? 'București' : (countyNameRo(code) ?? code))

/** Every county the map draws, by name: the tables list all of them, a county not served included. */
export const countyCodes = (geometry: CountyShapes) => geometry.counties.map(({ code }) => code).sort((a, b) => countyName(a).localeCompare(countyName(b), 'ro'))
