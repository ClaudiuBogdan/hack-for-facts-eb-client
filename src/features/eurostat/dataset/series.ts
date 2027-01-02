import { z } from 'zod'
import { getApiBaseUrl } from '@/config/env'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { fetchPublicApi } from '@/lib/api/ssr-visitor'
import type { Dataset } from './data'

export type Loaded = Extract<Dataset, { available: true }>
export type Filters = Readonly<Record<string, string>>

const page = z.object({
  publication: z.string(),
  snapshot: z.string().optional(),
  code: z.string(),
  available: z.literal(true),
  next: z.number().int().positive().nullable(),
})
export class SeriesUnavailable extends Error {}
const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
const observation = z.discriminatedUnion('status', [
  z.object({ period: z.string(), flag: z.string(), status: z.literal('missing'), value: z.null() }),
  z.object({
    period: z.string(),
    flag: z.string(),
    status: z.literal('numeric'),
    value: z
      .string()
      .regex(DECIMAL)
      .refine((v) => Number.isFinite(Number(v))),
  }),
])
const row = z.object({ dimensions: z.record(z.string(), z.string()), observations: z.array(observation) })
const series = page.extend({ items: z.array(row).max(1) })
export const seriesPage = page.extend({ items: z.array(row).max(100) })
export type Row = z.infer<typeof row>
export type Point = Row['observations'][number]
export const members = page.extend({ axis: z.string(), items: z.array(z.object({ code: z.string() })) })

/** One page of a pinned release. A refused selection is `SeriesUnavailable`; every other failure can be retried. */
export async function readPage(
  dataset: Loaded,
  operation: 'series' | 'members',
  params: Filters,
  signal: AbortSignal
): Promise<unknown> {
  const search = new URLSearchParams({ code: dataset.code, publication: dataset.publication, ...params })
  if (dataset.snapshot !== undefined) search.set('snapshot', dataset.snapshot)
  const response = await fetchPublicApi(`${getApiBaseUrl()}/api/v1/eurostat/${operation}?${search}`, {
    signal,
    referrerPolicy: API_FETCH_REFERRER_POLICY,
  })
  const isSelection = operation === 'series' || params.filters !== undefined
  if (isSelection && [400, 413].includes(response.status)) throw new SeriesUnavailable()
  if (!response.ok) throw new Error('Eurostat read failed')
  const result: unknown = await response.json()
  const header = page.parse(result)
  if (
    header.publication !== dataset.publication ||
    header.code !== dataset.code ||
    header.snapshot !== dataset.snapshot ||
    (header.next !== null && header.next <= Number(params.after))
  )
    throw new Error('Unexpected Eurostat page')
  return result
}

export async function readSeries(dataset: Loaded, filters: Filters, after: number, signal: AbortSignal) {
  const result = series.parse(
    await readPage(dataset, 'series', { filters: JSON.stringify(filters), after: String(after), limit: '1' }, signal)
  )
  const row = result.items[0]
  if (
    row &&
    (dataset.axes.some(({ axis }) => !Object.prototype.hasOwnProperty.call(row.dimensions, axis)) ||
      Object.entries(filters).some(([axis, value]) => row.dimensions[axis] !== value))
  )
    throw new Error('Unexpected Eurostat series')
  return result
}

export async function readMembers(dataset: Loaded, axis: string, after: number, signal: AbortSignal) {
  const result = members.parse(await readPage(dataset, 'members', { axis, after: String(after), limit: '100' }, signal))
  if (result.axis !== axis) throw new Error('Unexpected Eurostat axis')
  return result
}

/** One series only. */
export const downloadSeries = (dataset: Loaded, row: Row) => downloadRows(dataset, [row], dataset.code)

/** Several series of the same version, one after another, in the order given. */
export const downloadComparison = (dataset: Loaded, rows: readonly Row[]) =>
  downloadRows(dataset, rows, `${dataset.code}-comparison`)

/** Only published observations, as published. A missing measurement keeps its flag and an empty value. */
function downloadRows(dataset: Loaded, rows: readonly Row[], name: string) {
  const dimensions = dataset.axes.map(({ axis }) => axis)
  const lines = [
    ['dataset', ...dimensions, 'period', 'value', 'flag', 'publication', 'snapshot', 'accessed', 'source'],
    ...rows.flatMap((row) =>
      row.observations.map(({ period, value, flag }) => [
        dataset.code,
        ...dimensions.map((axis) => row.dimensions[axis]),
        period,
        value ?? '',
        flag,
        dataset.publication,
        dataset.snapshot ?? '',
        dataset.provenance.capturedAt,
        dataset.sourceUrl,
      ])
    ),
  ]
  const escape = (s: string) => `"${(/^[=+@\-\t\r]/.test(s) && !DECIMAL.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`
  const file = new Blob(['\uFEFF', lines.map((line) => line.map(escape).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const link = document.createElement('a')
  link.download = `${name}-${(dataset.snapshot ?? dataset.publication).slice(0, 12)}.csv`
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
