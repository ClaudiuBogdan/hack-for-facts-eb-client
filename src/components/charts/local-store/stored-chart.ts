import { z } from 'zod'
import { ChartSchema } from '@/schemas/charts'
import { createLogger } from '@/lib/logger'

const logger = createLogger('charts-local-store')

/** A chart as this browser keeps it: the address's chart plus what only the list knows about it. */
export const storedChartSchema = ChartSchema.and(
  z.object({
    favorite: z.boolean().optional().default(false),
    /** A deleted chart is kept, flagged, so an old link to it never brings it back to the list. */
    deleted: z.boolean().optional().default(false),
    /** The ids of the categories the chart is in. */
    categories: z.array(z.string()).optional().default([]),
  }),
)
export type StoredChart = z.infer<typeof storedChartSchema>

export const chartCategorySchema = z.object({
  id: z.string().default(() => crypto.randomUUID()),
  name: z.string(),
  createdAt: z.string().default(() => new Date().toISOString()),
  updatedAt: z.string().default(() => new Date().toISOString()),
})
export type ChartCategory = z.infer<typeof chartCategorySchema>

/**
 * The saved charts as the list reads them. Each record is parsed on read, so a chart saved by an older version gets
 * the fields added since (their defaults); one that is no chart at all is skipped, and logged.
 */
export function parseStoredCharts(records: readonly unknown[]): StoredChart[] {
  return records.flatMap((record) => {
    const parsed = storedChartSchema.safeParse(record)
    if (parsed.success) return [parsed.data]
    logger.warn('A saved chart could not be read and was skipped', { issues: parsed.error.issues.slice(0, 3) })
    return []
  })
}

/** The categories, sorted by name; a record that is no category is skipped. */
export function parseChartCategories(records: readonly unknown[]): ChartCategory[] {
  return records
    .flatMap((record) => {
      const parsed = chartCategorySchema.safeParse(record)
      return parsed.success ? [parsed.data] : []
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}
