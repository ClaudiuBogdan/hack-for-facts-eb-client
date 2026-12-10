import type { Table } from 'dexie'
import type { ChartsDatabase } from './charts-db'
import { parseChartCategories, parseStoredCharts, type ChartCategory, type StoredChart } from './stored-chart'

/** Where the charts lived before the database. The keys are left in place as a backup; a later release deletes them. */
export const LEGACY_CHARTS_KEY = 'saved-charts'
export const LEGACY_CATEGORIES_KEY = 'chart-categories'
const MIGRATED_KEY = 'migrated-from-local-storage'

export type MigrationResult = { readonly migrated: boolean; readonly charts: number; readonly categories: number }
const NOTHING_TO_DO: MigrationResult = { migrated: false, charts: 0, categories: 0 }

/**
 * Copies the charts and categories saved in localStorage into the database, once per browser: in one transaction,
 * which a second tab's copy waits on and then finds already done. Only what the database lacks is added, so nothing
 * saved there is ever overwritten; of two charts with one id, the first wins, as the old list showed it.
 */
export async function migrateFromLocalStorage(db: ChartsDatabase, storage: Pick<Storage, 'getItem'> = localStorage): Promise<MigrationResult> {
  // Every page asks; only the first ever copies. A plain read answers the rest, without a read-write transaction.
  if (await db.meta.get(MIGRATED_KEY)) return NOTHING_TO_DO
  return db.transaction('rw', db.charts, db.categories, db.meta, async () => {
    if (await db.meta.get(MIGRATED_KEY)) return NOTHING_TO_DO

    const charts = firstOfEachId(parseStoredCharts(readArray(storage, LEGACY_CHARTS_KEY)))
    const categories = firstOfEachId(parseChartCategories(readArray(storage, LEGACY_CATEGORIES_KEY)))
    // Read the keys first: a `bulkAdd` that met an existing key would abort the whole copy.
    const chartsToAdd = await missingFrom(db.charts, charts)
    const categoriesToAdd = await missingFrom(db.categories, categories)
    await db.charts.bulkAdd(chartsToAdd)
    await db.categories.bulkAdd(categoriesToAdd)

    const result = { migrated: true, charts: chartsToAdd.length, categories: categoriesToAdd.length }
    await db.meta.put({ key: MIGRATED_KEY, at: new Date().toISOString(), ...result })
    return result
  })
}

function readArray(storage: Pick<Storage, 'getItem'>, key: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(key) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function firstOfEachId<T extends { readonly id: string }>(items: readonly T[]): T[] {
  const firsts = new Map<string, T>()
  for (const item of items) if (!firsts.has(item.id)) firsts.set(item.id, item)
  return [...firsts.values()]
}

async function missingFrom<T extends StoredChart | ChartCategory>(table: Table<T, string>, items: readonly T[]): Promise<T[]> {
  const existing = await table.bulkGet(items.map((item) => item.id))
  return items.filter((_, index) => existing[index] === undefined)
}
