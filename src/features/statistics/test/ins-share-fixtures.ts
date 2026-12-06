// Real reads of four INS dataset pages, as the route's SSR loader made them against the dev API on 6 Dec 2026
// (`fetchDatasetTier0` + `resolveDatasetSeries`), trimmed to the fields the page reads. SOM101F keeps 2023 onwards.
import type { ResolvedDatasetSeries } from '@/features/statistics/lib/detail-series-resolution'
import type { StatisticsDatasetDetailSearch } from '@/schemas/statistics-search'
import type { StatisticsDatasetTier0 } from '@/schemas/statistics'
import pop107dSiruta65342 from './ins-share-reads/POP107D-siruta-65342.json'
import pop107d from './ins-share-reads/POP107D.json'
import som101eSiruta65342 from './ins-share-reads/SOM101E-siruta-65342.json'
import som101fSiruta65342 from './ins-share-reads/SOM101F-siruta-65342.json'

export type InsShareReadName = 'POP107D-siruta-65342' | 'POP107D' | 'SOM101E-siruta-65342' | 'SOM101F-siruta-65342'

export type InsShareRead = {
  readonly search: StatisticsDatasetDetailSearch
  readonly tier0: StatisticsDatasetTier0
  readonly series: ResolvedDatasetSeries
}

const READS: Record<InsShareReadName, unknown> = {
  'POP107D-siruta-65342': pop107dSiruta65342,
  POP107D: pop107d,
  'SOM101E-siruta-65342': som101eSiruta65342,
  'SOM101F-siruta-65342': som101fSiruta65342,
}

/** A fresh deep copy each call, so a test may edit its read without touching the next test's. */
export function insShareRead(name: InsShareReadName): InsShareRead {
  const read = structuredClone(READS[name]) as InsShareRead
  if (!read.tier0?.dataset?.code || !Array.isArray(read.series?.series?.observations)) throw new Error(`INS share fixture ${name} lost its shape`)
  return read
}
