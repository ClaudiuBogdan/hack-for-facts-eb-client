import type { Page } from '@playwright/test'

/** A chart as the browser database keeps it, as far as the specs read it. */
export type SavedChartRecord = { readonly id: string; readonly title: string; readonly favorite?: boolean; readonly deleted?: boolean }

/**
 * The charts saved in the page's browser database (`charts-local`, see `src/components/charts/local-store`), read
 * with the plain IndexedDB API. A browser that never saved a chart has no database: that reads as none, and the
 * database is not created by looking.
 */
export function readSavedCharts(page: Page): Promise<SavedChartRecord[]> {
  return page.evaluate(async () => {
    const databases = (await indexedDB.databases?.()) ?? []
    if (!databases.some((database) => database.name === 'charts-local')) return []
    return new Promise<SavedChartRecord[]>((resolve, reject) => {
      const opening = indexedDB.open('charts-local')
      opening.onerror = () => reject(opening.error)
      opening.onsuccess = () => {
        const db = opening.result
        if (!db.objectStoreNames.contains('charts')) {
          db.close()
          resolve([])
          return
        }
        const reading = db.transaction('charts').objectStore('charts').getAll()
        reading.onerror = () => reject(reading.error)
        reading.onsuccess = () => {
          db.close()
          resolve(reading.result as SavedChartRecord[])
        }
      }
    })
  })
}

export const savedChartIds = async (page: Page): Promise<string[]> => (await readSavedCharts(page)).map((chart) => chart.id)
