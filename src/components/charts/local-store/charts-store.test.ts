import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultChart } from '@/schemas/constants'
import type { Chart } from '@/schemas/charts'
import { openChartsDatabase } from './charts-db'
import { chartsStore, resetChartsStore, subscribeToOtherTabs } from './charts-store'
import { LEGACY_CATEGORIES_KEY, LEGACY_CHARTS_KEY } from './migrate-local-storage'

const logged = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn() }))
vi.mock('@/lib/logger', () => ({ createLogger: () => logged }))
vi.mock('@/lib/analytics', () => ({ Analytics: { capture: vi.fn(), EVENTS: { ChartDeleted: 'chart_deleted', ChartOpened: 'chart_opened' } } }))

const chart = (id: string, extra: Partial<Chart> = {}): Chart => ({ ...createDefaultChart(), id, title: `Grafic ${id}`, ...extra }) as Chart
const saved = async (id: string) => (await openChartsDatabase()).charts.get(id)

beforeEach(async () => {
  localStorage.clear()
  await resetChartsStore()
  logged.error.mockClear()
})
afterEach(async () => {
  vi.unstubAllGlobals()
  localStorage.clear()
  await resetChartsStore()
})

describe('the editor’s writes', () => {
  it('saves a chart opened for the first time, with the list’s fields', async () => {
    await chartsStore.saveChart(chart('a'))
    expect(await saved('a')).toMatchObject({ id: 'a', title: 'Grafic a', favorite: false, deleted: false, categories: [] })
  })

  it('never overwrites a saved chart when an older link to it is opened', async () => {
    await chartsStore.saveChart(chart('a', { title: 'Salvat' }))
    await chartsStore.toggleChartFavorite('a')
    await chartsStore.saveChart(chart('a', { title: 'Din link vechi' }))
    expect(await saved('a')).toMatchObject({ title: 'Salvat', favorite: true })
  })

  it('merges an edit into the saved chart, keeping its star, deleted mark and categories', async () => {
    await chartsStore.saveChart(chart('a'))
    await chartsStore.toggleChartFavorite('a')
    await chartsStore.toggleChartCategory('a', 'c1')
    await chartsStore.updateSavedChart(chart('a', { title: 'Nou', description: 'Sursa' }))
    expect(await saved('a')).toMatchObject({ title: 'Nou', description: 'Sursa', favorite: true, categories: ['c1'] })
  })

  it('does not save a chart through an edit alone', async () => {
    await chartsStore.updateSavedChart(chart('never-opened'))
    expect(await saved('never-opened')).toBeUndefined()
  })

  it('lands an edit made right after entering, before the database has even opened', async () => {
    const entered = chartsStore.saveChart(chart('a', { title: 'La intrare' }))
    const edited = chartsStore.updateSavedChart(chart('a', { title: 'Editat imediat' }))
    await Promise.all([entered, edited])
    expect((await saved('a'))?.title).toBe('Editat imediat')
  })

  it('keeps the last of a burst of edits', async () => {
    await chartsStore.saveChart(chart('a'))
    const edits = ['B', 'Bu', 'Buget', 'Buget 2024'].map((title) => chartsStore.updateSavedChart(chart('a', { title })))
    await Promise.all(edits)
    expect((await saved('a'))?.title).toBe('Buget 2024')
  })

  it('never writes one chart’s edit into another', async () => {
    await chartsStore.saveChart(chart('a', { title: 'A' }))
    await chartsStore.saveChart(chart('b', { title: 'B' }))
    await Promise.all([chartsStore.updateSavedChart(chart('a', { title: 'A nou' })), chartsStore.updateSavedChart(chart('b', { title: 'B nou' }))])
    expect((await saved('a'))?.title).toBe('A nou')
    expect((await saved('b'))?.title).toBe('B nou')
  })

  it('reports a database that cannot open once, however many edits follow', async () => {
    await resetChartsStore()
    vi.stubGlobal('indexedDB', undefined)
    await chartsStore.saveChart(chart('a'))
    for (const title of ['x', 'xy', 'xyz']) await chartsStore.updateSavedChart(chart('a', { title }))
    expect(logged.error).toHaveBeenCalledTimes(1)
  })

  it('tries the database again on the next call after a failed open', async () => {
    await resetChartsStore()
    vi.stubGlobal('indexedDB', undefined)
    await chartsStore.saveChart(chart('a'))
    vi.unstubAllGlobals()
    await chartsStore.saveChart(chart('b'))
    expect(await saved('b')).toBeDefined()
  })

  it('logs, and never throws, when this browser cannot open the database', async () => {
    await resetChartsStore()
    vi.stubGlobal('indexedDB', undefined)
    await expect(chartsStore.saveChart(chart('a'))).resolves.toBeUndefined()
    await expect(chartsStore.updateSavedChart(chart('a'))).resolves.toBeUndefined()
    expect(logged.error).toHaveBeenCalled()
  })
})

describe('prepare', () => {
  it('opens the database and copies the localStorage charts before the first call', async () => {
    localStorage.setItem(LEGACY_CHARTS_KEY, JSON.stringify([chart('a')]))
    chartsStore.prepare()
    await vi.waitFor(async () => expect(await (await openChartsDatabase()).charts.count()).toBe(1))
  })

  it('never rejects when this browser cannot open the database', async () => {
    await resetChartsStore()
    vi.stubGlobal('indexedDB', undefined)
    chartsStore.prepare()
    await new Promise((resolve) => setTimeout(resolve, 20))
    await expect(chartsStore.saveChart(chart('a'))).resolves.toBeUndefined()
  })
})

describe('the list', () => {
  it('reads the charts copied over from localStorage, newest first, without the deleted ones', async () => {
    const at = (hour: number) => `2026-12-01T${String(hour).padStart(2, '0')}:00:00.000Z`
    localStorage.setItem(
      LEGACY_CHARTS_KEY,
      JSON.stringify([chart('old', { createdAt: at(1) }), chart('new', { createdAt: at(5) }), { ...chart('gone', { createdAt: at(9) }), deleted: true }]),
    )
    localStorage.setItem(LEGACY_CATEGORIES_KEY, JSON.stringify([{ id: 'c1', name: 'Bugete', createdAt: at(1), updatedAt: at(1) }]))
    expect((await chartsStore.loadSavedCharts()).map((c) => c.id)).toEqual(['new', 'old'])
    expect((await chartsStore.loadCategories()).map((c) => c.name)).toEqual(['Bugete'])
  })

  it('sees an edit queued just before it reads', async () => {
    await chartsStore.saveChart(chart('a'))
    void chartsStore.updateSavedChart(chart('a', { title: 'Tocmai editat' }))
    expect((await chartsStore.loadSavedCharts())[0]?.title).toBe('Tocmai editat')
  })

  it('deletes a chart by marking it, so an old link to it does not bring it back', async () => {
    await chartsStore.saveChart(chart('a'))
    await chartsStore.deleteChart('a')
    await chartsStore.saveChart(chart('a'))
    expect(await chartsStore.loadSavedCharts()).toEqual([])
    expect(await saved('a')).toMatchObject({ deleted: true })
  })

  it('stars and unstars a chart', async () => {
    await chartsStore.saveChart(chart('a'))
    await chartsStore.toggleChartFavorite('a')
    expect((await saved('a'))?.favorite).toBe(true)
    await chartsStore.toggleChartFavorite('a')
    expect((await saved('a'))?.favorite).toBe(false)
  })
})

describe('categories', () => {
  it('creates a category, refusing an empty name or one that exists in any case', async () => {
    const created = await chartsStore.createCategory('  Bugete  ')
    expect(created.name).toBe('Bugete')
    await expect(chartsStore.createCategory('bugete')).rejects.toThrow('A category with this name already exists')
    await expect(chartsStore.createCategory('   ')).rejects.toThrow('Category name cannot be empty')
  })

  it('renames a category', async () => {
    const { id } = await chartsStore.createCategory('Veche')
    await chartsStore.renameCategory(id, ' Nouă ')
    expect((await chartsStore.loadCategories())[0]?.name).toBe('Nouă')
  })

  it('files a chart under a category and out again', async () => {
    await chartsStore.saveChart(chart('a'))
    await chartsStore.toggleChartCategory('a', 'c1')
    expect((await saved('a'))?.categories).toEqual(['c1'])
    await chartsStore.toggleChartCategory('a', 'c1')
    expect((await saved('a'))?.categories).toEqual([])
  })

  it('deletes a category and takes it off every chart', async () => {
    const { id } = await chartsStore.createCategory('Bugete')
    await chartsStore.saveChart(chart('a'))
    await chartsStore.saveChart(chart('b'))
    await chartsStore.toggleChartCategory('a', id)
    await chartsStore.toggleChartCategory('a', 'other')
    await chartsStore.deleteCategory(id)
    expect(await chartsStore.loadCategories()).toEqual([])
    expect((await saved('a'))?.categories).toEqual(['other'])
  })
})

describe('backup and import', () => {
  it('backs up every chart, the deleted ones too, with the categories', async () => {
    await chartsStore.saveChart(chart('a'))
    await chartsStore.saveChart(chart('b'))
    await chartsStore.deleteChart('b')
    await chartsStore.createCategory('Bugete')
    const backup = await chartsStore.createBackup()
    expect(backup).toMatchObject({ type: 'charts-backup', version: 1 })
    expect(backup.charts.map((c) => c.id).sort()).toEqual(['a', 'b'])
    expect(backup.categories).toHaveLength(1)
  })

  it('previews and imports a backup', async () => {
    await chartsStore.saveChart(chart('a', { title: 'Existent' }))
    const backup = { type: 'charts-backup', version: 1, charts: [{ ...chart('a', { title: 'Importat' }) }, chart('b')], categories: [] }
    await expect(chartsStore.previewImport(backup)).resolves.toMatchObject({ ok: true, preview: { unique: 1, conflicts: [{ id: 'a' }] } })
    await expect(chartsStore.importBackup(backup, 'replace')).resolves.toEqual({ ok: true, result: { added: 1, replaced: 1, duplicated: 0, skipped: 0 } })
    expect((await saved('a'))?.title).toBe('Importat')
    expect(await saved('b')).toBeDefined()
  })

  it('refuses what is not a backup', async () => {
    await expect(chartsStore.previewImport({ charts: 'nope' })).resolves.toMatchObject({ ok: false })
    await expect(chartsStore.importBackup({ charts: 'nope' }, 'skip')).resolves.toMatchObject({ ok: false })
  })

  it('imports all or nothing: a failed write leaves no new category behind', async () => {
    const db = await openChartsDatabase()
    vi.spyOn(db.charts, 'bulkPut').mockRejectedValueOnce(new Error('disk full'))
    const backup = { charts: [chart('n')], categories: [{ id: 'c-new', name: 'Nouă', createdAt: 'x', updatedAt: 'x' }] }
    await expect(chartsStore.importBackup(backup, 'skip')).resolves.toEqual({ ok: false, error: 'Failed to persist imported charts' })
    expect(await chartsStore.loadCategories()).toEqual([])
    expect(await saved('n')).toBeUndefined()
  })
})

describe('other tabs', () => {
  it('are told only when something changed: opening a chart already saved is no change', async () => {
    await chartsStore.saveChart(chart('a'))
    const heard = vi.fn()
    const otherTab = new BroadcastChannel('charts-local')
    otherTab.onmessage = heard
    await chartsStore.saveChart(chart('a'))
    await chartsStore.updateSavedChart(chart('never-saved'))
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(heard).not.toHaveBeenCalled()
    await chartsStore.saveChart(chart('b'))
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(1))
    otherTab.close()
  })

  it('hears another tab’s writes, and not its own', async () => {
    const heard = vi.fn()
    const unsubscribe = subscribeToOtherTabs(heard)
    await chartsStore.saveChart(chart('a'))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(heard).not.toHaveBeenCalled()

    const otherTab = new BroadcastChannel('charts-local')
    otherTab.postMessage({ from: 'another-tab' })
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(1))
    otherTab.close()
    unsubscribe()
  })
})
