import { z } from 'zod'
import { EU, MEMBERS, type Series } from '../model'
import { EurostatError } from './error'
import { expectedAxes, FIRST_YEAR, sourceUrl, type SeriesSource } from './source'

const MAX_CELLS = 5000
const HOME = 'RO'

const cellKey = z.string().regex(/^(0|[1-9]\d*)$/)

const envelopeSchema = z.object({
  warning: z.unknown().optional(),
  error: z.unknown().optional(),
})

const axisSchema = z.object({
  category: z.object({ index: z.record(z.string(), z.number().int().nonnegative()) }),
})

/** A real calendar time. Eurostat writes `+0100`; ISO 8601 and `Date` want `+01:00`. */
const updatedSchema = z
  .string()
  .transform((text) => text.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))
  .pipe(z.iso.datetime({ offset: true }))

/** JSON-stat 2.0 as Eurostat writes it: sparse cells keyed by row-major position. */
const datasetSchema = z.object({
  version: z.literal('2.0'),
  class: z.literal('dataset'),
  updated: updatedSchema,
  id: z.array(z.string()),
  size: z.array(z.number().int().positive()),
  dimension: z.record(z.string(), axisSchema),
  value: z.record(cellKey, z.number().nullable()),
  status: z.record(cellKey, z.string()).optional(),
  extension: z.object({ id: z.string() }),
})

type Axis = Readonly<Record<string, number>>

function check(ok: boolean, problem: string): asserts ok {
  if (!ok) throw new EurostatError('invalid', `Unexpected Eurostat response: ${problem}`)
}

function readDataset(payload: unknown): z.infer<typeof datasetSchema> {
  const envelope = envelopeSchema.safeParse(payload)
  if (envelope.data?.warning) {
    throw new EurostatError('preparing', 'Eurostat is still preparing the response')
  }
  if (envelope.data?.error) {
    throw new EurostatError('unavailable', 'Eurostat returned an error body')
  }
  const dataset = datasetSchema.safeParse(payload)
  if (!dataset.success) {
    throw new EurostatError('invalid', 'Unexpected Eurostat response: structure', {
      cause: dataset.error,
    })
  }
  return dataset.data
}

function readAxis(axis: z.infer<typeof axisSchema> | undefined, size: number): Axis {
  check(axis !== undefined, 'missing dimension')
  const positions = Object.values(axis.category.index)
  check(
    positions.length === size &&
      new Set(positions).size === size &&
      positions.every((position) => position < size),
    'dimension positions'
  )
  return axis.category.index
}

const sameCodes = (actual: readonly string[], expected: readonly string[]): boolean =>
  actual.length === expected.length && expected.every((code) => actual.includes(code))

/** Validates a whole response against its request, then extracts one metric from it. */
export function parseSeries(payload: unknown, source: SeriesSource, retrieved: string): Series {
  const { id, size, dimension, value, status = {}, extension, updated } = readDataset(payload)
  const expected = expectedAxes(source)

  check(extension.id.toLowerCase() === source.code, 'dataset code')
  check(size.length === id.length && sameCodes(id, [...Object.keys(expected), 'time']), 'dimensions')

  const cells = size.reduce((product, length) => product * length, 1)
  if (cells > MAX_CELLS) throw new EurostatError('too-large', `Response has ${cells} cells`)
  check(
    [...Object.keys(value), ...Object.keys(status)].every((key) => Number(key) < cells),
    'cell out of range'
  )

  const axes: Readonly<Record<string, Axis>> = Object.fromEntries(
    id.map((name, i) => [name, readAxis(dimension[name], size[i])])
  )
  const selected: Record<string, string> = {}
  for (const [name, codes] of Object.entries(expected)) {
    check(sameCodes(Object.keys(axes[name]), codes), `codes of ${name}`)
    if (name === 'geo') continue
    const code = codes.length === 1 ? codes[0] : source.pick?.[name]
    check(code !== undefined && codes.includes(code), `no single code for ${name}`)
    selected[name] = code
  }

  const periods = Object.keys(axes.time).sort()
  const lastYear = Number(updated.slice(0, 4))
  check(
    periods.every(
      (period) => /^\d{4}$/.test(period) && Number(period) >= FIRST_YEAR && Number(period) <= lastYear
    ),
    'time periods'
  )

  const observations = [...MEMBERS, EU].flatMap((geo) =>
    periods.map((time) => {
      const codes: Readonly<Record<string, string>> = { ...selected, geo, time }
      const cell = id.reduce((offset, name, i) => offset * size[i] + axes[name][codes[name]], 0)
      return { geo, year: Number(time), value: value[cell] ?? null, flag: status[cell] ?? '' }
    })
  )

  // Every comparison starts from Romania, so this also rejects an all-null metric.
  if (!observations.some((point) => point.geo === HOME && point.value !== null)) {
    throw new EurostatError('empty', `No value for ${HOME} in ${source.code} ${source.id}`)
  }

  return {
    id: source.id,
    code: source.code,
    updated,
    retrieved,
    url: sourceUrl(source),
    observations,
  }
}
