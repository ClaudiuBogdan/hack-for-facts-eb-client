import { useCallback, useEffect, useState } from 'react'
import { createLogger } from '@/lib/logger'
import { chartsStore, subscribeToOtherTabs, type ChartCategory, type StoredChart } from '@/components/charts/local-store/charts-store'

const logger = createLogger('saved-charts-list')

/**
 * The saved charts and categories for the chart list. They live in this browser's database, which the server cannot
 * read, so they load after mount; `loaded` tells the list not to show its empty state before they have. Another tab's
 * change reloads them; this tab's own clicks update the state directly (`setCharts`, `setCategories`).
 */
export function useSavedCharts() {
  const [charts, setCharts] = useState<StoredChart[]>([])
  const [categories, setCategories] = useState<readonly ChartCategory[]>([])
  const [loaded, setLoaded] = useState(false)

  const reload = useCallback(async () => {
    try {
      const [nextCharts, nextCategories] = await Promise.all([chartsStore.loadSavedCharts(), chartsStore.loadCategories()])
      setCharts(nextCharts)
      setCategories(nextCategories)
    } catch (error) {
      logger.error('Could not read the saved charts', undefined, error instanceof Error ? error : new Error(String(error)))
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void reload()
    return subscribeToOtherTabs(() => void reload())
  }, [reload])

  return { charts, setCharts, categories, setCategories, loaded, reload }
}
