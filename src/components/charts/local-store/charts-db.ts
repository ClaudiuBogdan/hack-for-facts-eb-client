import Dexie, { type Table } from 'dexie'
import type { ChartCategory, StoredChart } from './stored-chart'

/**
 * The browser database behind the saved charts. Only this module imports Dexie, and the store loads it with
 * `import()` on its first storage call, so no page carries Dexie until it touches saved charts.
 */
export const CHARTS_DB_NAME = 'charts-local'

/** A bookkeeping record, such as the mark that the localStorage charts were copied over. */
export type ChartsMetaRecord = { readonly key: string; readonly [field: string]: unknown }

export class ChartsDatabase extends Dexie {
  charts!: Table<StoredChart, string>
  categories!: Table<ChartCategory, string>
  meta!: Table<ChartsMetaRecord, string>

  constructor() {
    super(CHARTS_DB_NAME)
    // `*categories`: a chart is found under each of its categories (deleting a category edits only those charts).
    this.version(1).stores({ charts: 'id, *categories', categories: 'id', meta: 'key' })
  }
}

let opening: Promise<ChartsDatabase> | undefined

/** The database, opened once per page. Rejects when this browser cannot open IndexedDB; the next call tries again. */
export function openChartsDatabase(): Promise<ChartsDatabase> {
  opening ??= (async () => {
    if (typeof indexedDB === 'undefined') throw new Error('IndexedDB is not available in this browser')
    const db = new ChartsDatabase()
    await db.open()
    return db
  })().catch((error: unknown) => {
    opening = undefined
    throw error
  })
  return opening
}

/** Closes and deletes the database (tests start each case from an empty one). */
export async function deleteChartsDatabase(): Promise<void> {
  const db = await opening?.catch(() => undefined)
  opening = undefined
  db?.close()
  await Dexie.delete(CHARTS_DB_NAME)
}
