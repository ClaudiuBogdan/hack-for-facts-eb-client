import { z } from 'zod'
import { parseSeries } from '@/features/eurostat/api/parse-series'
import type { SeriesSource } from '@/features/eurostat/api/source'
import type { Release } from '@/features/eurostat/explorer/publication'
import type { MetricId } from '@/features/eurostat/model'
import balance from './fixtures/balance.json'
import spending from './fixtures/function.json'
import jobs from './fixtures/jobs.json'
import poverty from './fixtures/poverty.json'
import pps from './fixtures/pps.json'
import specs from './fixtures/series.json'
import totals from './fixtures/totals.json'

/** Unedited Eurostat responses, captured with the queries in `series.json`. */
const CAPTURES = { balance, totals, function: spending, poverty, jobs, pps }
const CAPTURED_ON = '2026-12-29'

type MetricSource = Pick<SeriesSource, 'pick' | 'implied'> & {
  readonly group: keyof typeof CAPTURES
}

const METRICS: Readonly<Record<MetricId, MetricSource>> = {
  B9: { group: 'balance', pick: { na_item: 'B9' } },
  GD: { group: 'balance', pick: { na_item: 'GD' } },
  TE: { group: 'totals', pick: { na_item: 'TE' } },
  TR: { group: 'totals', pick: { na_item: 'TR' } },
  GF09: { group: 'function', pick: { cofog99: 'GF09' } },
  GF07: { group: 'function', pick: { cofog99: 'GF07' } },
  GF10: { group: 'function', pick: { cofog99: 'GF10' } },
  GF02: { group: 'function', pick: { cofog99: 'GF02' } },
  AROPE: { group: 'poverty' },
  UNE: { group: 'jobs' },
  PPS: {
    group: 'pps',
    implied: { indic_ppp: 'VI_PPS_EU27_2020_HAB', ppp_cat18: 'GDP' },
  },
}

const specSchema = z.tuple([z.string(), z.record(z.string(), z.union([z.string(), z.array(z.string())]))])

function sourceOf(id: MetricId): SeriesSource {
  const { group, pick, implied } = METRICS[id]
  const [code, filters] = specSchema.parse(specs[group])
  return { id, code, filters, pick, implied }
}

let saved: Release | undefined

/** The captured series, checked like a live response, as a release without a publication. Same object on every call. */
export function savedRelease(): Release {
  saved ??= {
    series: (Object.keys(METRICS) as MetricId[]).map((id) =>
      parseSeries(CAPTURES[METRICS[id].group], sourceOf(id), CAPTURED_ON)
    ),
  }
  return saved
}
