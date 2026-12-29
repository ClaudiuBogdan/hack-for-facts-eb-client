import type { Chart } from '@/schemas/charts'
import { t } from '@lingui/core/macro'
import { Analytics } from '@/lib/analytics'
import { createLogger } from '@/lib/logger'
import type { ChartsDatabase } from './charts-db'
import {
  createBackupFile,
  parseBackup,
  planBackupImport,
  previewBackupImport,
  type ChartsBackupFile,
  type ConflictStrategy,
  type ImportPreview,
  type ImportResult,
  type SavedChartsSnapshot,
} from './charts-backup'
import { migrateFromLocalStorage } from './migrate-local-storage'
import { parseChartCategories, parseStoredCharts, type ChartCategory, type StoredChart } from './stored-chart'
import { createWriteQueue } from './write-queue'

const logger = createLogger('charts-local-store')

/**
 * The charts this browser keeps: the copy behind the chart list, its stars, categories and backup. The chart being
 * edited lives in the address; the editor only writes here, never waits on it, and never touches more than its own
 * chart. Every call runs through one queue, in the order it was made (see `write-queue.ts`), so a chart's save on
 * entering lands before its first edit and a read sees every write made before it. Each write is one transaction.
 */
export type ChartsStore = {
  /** Starts opening the database (and the one-time copy) now, so the first call does not wait on it. The chart routes'
   *  loaders call it, while the page's own code loads. A failure is left for that first call to report. */
  readonly prepare: () => void
  /** Saves a chart opened for the first time; a chart this browser already has is left as it is. Never rejects. */
  readonly saveChart: (chart: Chart) => Promise<void>
  /** Writes an edit into the saved chart, keeping its star, deleted mark and categories; edits of one chart made
   *  faster than they can be written become one write. Nothing happens for a chart never saved. Never rejects. */
  readonly updateSavedChart: (chart: Chart) => Promise<void>
  /** The charts for the list: newest first, without the deleted ones. */
  readonly loadSavedCharts: () => Promise<StoredChart[]>
  readonly loadCategories: () => Promise<ChartCategory[]>
  /** Marks the chart deleted (kept, so an old link to it does not bring it back to the list). */
  readonly deleteChart: (chartId: string) => Promise<void>
  readonly toggleChartFavorite: (chartId: string) => Promise<void>
  readonly toggleChartCategory: (chartId: string, categoryId: string) => Promise<void>
  /** Rejects on an empty name or one that exists, in any case. */
  readonly createCategory: (name: string) => Promise<ChartCategory>
  readonly renameCategory: (categoryId: string, name: string) => Promise<void>
  /** Deletes the category and takes it off every chart. */
  readonly deleteCategory: (categoryId: string) => Promise<void>
  /** Every chart, the deleted ones too, and the categories. */
  readonly createBackup: () => Promise<ChartsBackupFile>
  readonly previewImport: (input: unknown) => Promise<{ readonly ok: true; readonly preview: ImportPreview; readonly backup: ChartsBackupFile } | ImportFailure>
  /** All or nothing, in one transaction. */
  readonly importBackup: (input: unknown, strategy: ConflictStrategy) => Promise<{ readonly ok: true; readonly result: ImportResult } | ImportFailure>
}
type ImportFailure = { readonly ok: false; readonly error: string }

let ready: Promise<ChartsDatabase> | undefined
let unavailableReported = false
const queue = createWriteQueue()

/** A category name that cannot be used (empty, or taken); its message is meant for the person. */
export class CategoryNameError extends Error {}

/** This browser's database could not be opened (or filled from localStorage); reported once per page. */
class ChartsDatabaseUnavailable extends Error {}

/**
 * The database, opened and filled from localStorage once per page, on the first call that needs it. A failure is
 * reported once and not kept: the next call tries again (a failed copy too: it marks itself done only once it lands).
 */
function database(): Promise<ChartsDatabase> {
  ready ??= (async () => {
    const { openChartsDatabase } = await import('./charts-db')
    const db = await openChartsDatabase()
    await migrateFromLocalStorage(db)
    return db
  })().catch((error: unknown) => {
    ready = undefined
    if (!unavailableReported) {
      unavailableReported = true
      logger.error('Could not open the saved charts database', undefined, asError(error))
    }
    throw new ChartsDatabaseUnavailable('The saved charts database is not available', { cause: error })
  })
  return ready
}

/** Runs a storage task in its turn in the queue. */
const queued = <T>(task: (db: ChartsDatabase) => Promise<T>): Promise<T> => queue.run(async () => task(await database()))

/** A queued task that changes the saved charts: other tabs are told once it has landed. */
const changing = async <T>(task: (db: ChartsDatabase) => Promise<T>): Promise<T> => {
  const result = await queued(task)
  tellOtherTabs()
  return result
}

/** For the editor's writes, which nobody awaits: a failure is logged (a database that cannot open, once), never thrown. */
const quietly = (what: string, done: Promise<unknown>): Promise<void> =>
  done.then(
    () => undefined,
    (error: unknown) => {
      if (!(error instanceof ChartsDatabaseUnavailable)) logger.error(`Could not ${what}`, undefined, asError(error))
    },
  )

const asError = (error: unknown): Error => (error instanceof Error ? error : new Error(String(error)))

const snapshot = async (db: ChartsDatabase): Promise<SavedChartsSnapshot> => ({
  charts: parseStoredCharts(await db.charts.toArray()),
  categories: parseChartCategories(await db.categories.toArray()),
})

const newestFirst = (a: StoredChart, b: StoredChart) => Date.parse(b.createdAt) - Date.parse(a.createdAt)

export const chartsStore: ChartsStore = {
  prepare: () => {
    database().catch(() => undefined)
  },

  saveChart: (chart) =>
    quietly(
      'save the chart',
      queued((db) =>
        db.transaction('rw', db.charts, async () => {
          if (await db.charts.get(chart.id)) return false
          await db.charts.add({ ...chart, favorite: false, deleted: false, categories: [] })
          return true
        }),
      ).then((added) => {
        if (!added) return
        tellOtherTabs()
        // The event's action keeps its old name, so the analytics series stays continuous.
        Analytics.capture(Analytics.EVENTS.ChartOpened, { chart_id: chart.id, action: 'saved_to_local_storage' })
      }),
    ),

  updateSavedChart: ({ id, ...changes }) =>
    quietly(
      'save the chart edit',
      queue.runLatest(id, async () => {
        const db = await database()
        if ((await db.charts.update(id, changes)) > 0) tellOtherTabs()
      }),
    ),

  loadSavedCharts: () => queued(async (db) => parseStoredCharts(await db.charts.toArray()).filter((chart) => !chart.deleted).sort(newestFirst)),

  loadCategories: () => queued(async (db) => parseChartCategories(await db.categories.toArray())),

  deleteChart: async (chartId) => {
    await changing((db) => db.charts.update(chartId, { deleted: true }))
    Analytics.capture(Analytics.EVENTS.ChartDeleted, { chart_id: chartId })
  },

  toggleChartFavorite: async (chartId) => {
    await changing((db) =>
      db.charts
        .where(':id')
        .equals(chartId)
        .modify((chart) => {
          chart.favorite = !chart.favorite
        }),
    )
  },

  toggleChartCategory: async (chartId, categoryId) => {
    await changing((db) =>
      db.charts
        .where(':id')
        .equals(chartId)
        .modify((chart) => {
          const current = chart.categories ?? []
          chart.categories = current.includes(categoryId) ? current.filter((id) => id !== categoryId) : [...current, categoryId]
          chart.updatedAt = new Date().toISOString()
        }),
    )
  },

  createCategory: async (name) => {
    const trimmed = name.trim()
    if (trimmed.length === 0) throw new CategoryNameError('Category name cannot be empty')
    return changing((db) =>
      db.transaction('rw', db.categories, async () => {
        const existing = parseChartCategories(await db.categories.toArray())
        if (existing.some((category) => category.name.toLowerCase() === trimmed.toLowerCase())) throw new CategoryNameError(t`A category with this name already exists`)
        const now = new Date().toISOString()
        const category: ChartCategory = { id: crypto.randomUUID(), name: trimmed, createdAt: now, updatedAt: now }
        await db.categories.add(category)
        return category
      }),
    )
  },

  renameCategory: async (categoryId, name) => {
    await changing((db) => db.categories.update(categoryId, { name: name.trim(), updatedAt: new Date().toISOString() }))
  },

  deleteCategory: async (categoryId) => {
    await changing((db) =>
      db.transaction('rw', db.categories, db.charts, async () => {
        await db.categories.delete(categoryId)
        await db.charts
          .where('categories')
          .equals(categoryId)
          .modify((chart) => {
            chart.categories = chart.categories.filter((id) => id !== categoryId)
          })
      }),
    )
  },

  createBackup: () => queued(async (db) => createBackupFile(await snapshot(db))),

  previewImport: async (input) => {
    const parsed = parseBackup(input)
    if (!parsed.ok) return parsed
    const { backup } = parsed
    return queued(async (db) => ({ ok: true as const, backup, preview: previewBackupImport(backup, await snapshot(db)) }))
  },

  importBackup: async (input, strategy) => {
    const parsed = parseBackup(input)
    if (!parsed.ok) return parsed
    const { backup } = parsed
    try {
      const result = await changing((db) =>
        db.transaction('rw', db.charts, db.categories, async () => {
          const plan = planBackupImport({ backup, current: await snapshot(db), strategy })
          await db.categories.bulkAdd([...plan.categories])
          await db.charts.bulkPut([...plan.charts])
          return plan.result
        }),
      )
      return { ok: true, result }
    } catch (error) {
      logger.error('Could not import the charts backup', undefined, asError(error))
      return { ok: false, error: 'Failed to persist imported charts' }
    }
  },
}

// ---------------------------------------------------------------------------------------------------------------------
// Other tabs. localStorage's `storage` event does not fire for IndexedDB, so each write is announced on a channel. A tab
// ignores its own announcements: its list already shows its own clicks, and re-reading would re-parse every chart.

const CHANNEL_NAME = 'charts-local'
let tabId: string | undefined
let channel: BroadcastChannel | undefined

const thisTab = () => (tabId ??= crypto.randomUUID())

function tellOtherTabs(): void {
  if (typeof BroadcastChannel === 'undefined') return
  channel ??= new BroadcastChannel(CHANNEL_NAME)
  channel.postMessage({ from: thisTab() })
}

/** Calls `listener` when another tab of this site changes the saved charts. Returns the unsubscribe. */
export function subscribeToOtherTabs(listener: () => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {}
  const listening = new BroadcastChannel(CHANNEL_NAME)
  listening.onmessage = (event: MessageEvent<{ readonly from?: string }>) => {
    if (event.data?.from !== thisTab()) listener()
  }
  return () => listening.close()
}

/** Waits for every queued call, then deletes the database and forgets it (tests start each case empty). */
export async function resetChartsStore(): Promise<void> {
  await queue.idle()
  const { deleteChartsDatabase } = await import('./charts-db')
  ready = undefined
  unavailableReported = false
  await deleteChartsDatabase()
  channel?.close()
  channel = undefined
}

export type { ChartCategory, StoredChart } from './stored-chart'
export type { ChartsBackupFile, ConflictStrategy, ImportPreview, ImportResult } from './charts-backup'
