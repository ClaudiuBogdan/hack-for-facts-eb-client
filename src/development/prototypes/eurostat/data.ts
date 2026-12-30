import { t } from '@lingui/core/macro'
import { z } from 'zod'
import { EurostatError, type EurostatErrorKind } from '@/features/eurostat/api/error'
import { parseSeries } from '@/features/eurostat/api/parse-series'
import { requestSeries } from '@/features/eurostat/api/request-series'
import type { SeriesSource } from '@/features/eurostat/api/source'
import type { MetricId, Series } from '@/features/eurostat/model'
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
  PPS: { group: 'pps', implied: { indic_ppp: 'VI_PPS_EU27_2020_HAB', ppp_cat18: 'GDP' } },
}

const specSchema = z.tuple([z.string(), z.record(z.string(), z.union([z.string(), z.array(z.string())]))])

function sourceOf(id: MetricId): SeriesSource {
  const { group, pick, implied } = METRICS[id]
  const [code, filters] = specSchema.parse(specs[group])
  return { id, code, filters, pick, implied }
}

function errorText(kind: EurostatErrorKind): string {
  switch (kind) {
    case 'preparing':
      return t`Eurostat pregătește datele. Reîncearcă mai târziu.`
    case 'rate-limited':
      return t`Eurostat limitează cererile. Reîncearcă mai târziu.`
    case 'too-large':
      return t`Răspunsul Eurostat este prea mare.`
    case 'unavailable':
      return t`Eurostat nu a putut răspunde. Reîncearcă mai târziu.`
    case 'timeout':
      return t`Eurostat nu a răspuns la timp. Reîncearcă.`
    case 'network':
      return t`Nu am putut contacta Eurostat. Verifică conexiunea și reîncearcă.`
    case 'invalid':
      return t`Răspunsul Eurostat nu are structura așteptată.`
    case 'empty':
      return t`Din răspunsul Eurostat lipsesc valorile României pentru cel puțin un indicator cerut.`
  }
}

const saved = new Map<MetricId, Series>()

/** The captured series, checked like a live response. Same object on every call. */
export function savedSeries(id: MetricId): Series {
  const known = saved.get(id)
  if (known) return known
  const series = parseSeries(CAPTURES[METRICS[id].group], sourceOf(id), CAPTURED_ON)
  saved.set(id, series)
  return series
}

/** The metrics that arrive in the same Eurostat response as `id`, itself included. */
export function requestMetrics(id: MetricId): readonly MetricId[] {
  return (Object.keys(METRICS) as MetricId[]).filter((other) => METRICS[other].group === METRICS[id].group)
}

/**
 * Reads from Eurostat now every series that shares the request of `id`. Call only when the reader asks for it.
 * Rejects with `signal.reason` on cancel, else with an error whose message is for the reader.
 */
export async function fetchRequest(id: MetricId, signal: AbortSignal): Promise<readonly Series[]> {
  try {
    return await requestSeries(requestMetrics(id).map(sourceOf), signal)
  } catch (cause) {
    if (cause instanceof EurostatError) throw new Error(errorText(cause.kind), { cause })
    throw cause
  }
}
