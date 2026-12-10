import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultChart } from '@/schemas/constants'
import { deleteChartsDatabase, openChartsDatabase } from './charts-db'
import { LEGACY_CATEGORIES_KEY, LEGACY_CHARTS_KEY, migrateFromLocalStorage } from './migrate-local-storage'

vi.mock('@/lib/logger', () => ({ createLogger: () => ({ warn: vi.fn(), error: vi.fn() }) }))

const chart = (id: string, title = `Grafic ${id}`, extra: Record<string, unknown> = {}) => ({ ...createDefaultChart(), id, title, ...extra })
const category = (id: string, name: string) => ({ id, name, createdAt: '2026-11-30T00:00:00.000Z', updatedAt: '2026-11-30T00:00:00.000Z' })

function seedLegacy(charts: unknown, categories: unknown = []) {
  localStorage.setItem(LEGACY_CHARTS_KEY, typeof charts === 'string' ? charts : JSON.stringify(charts))
  localStorage.setItem(LEGACY_CATEGORIES_KEY, JSON.stringify(categories))
}

beforeEach(async () => {
  localStorage.clear()
  await deleteChartsDatabase()
})
afterEach(async () => {
  localStorage.clear()
  await deleteChartsDatabase()
})

describe('migrateFromLocalStorage', () => {
  it('copies the saved charts and categories, with their flags, and leaves the old keys as a backup', async () => {
    seedLegacy([chart('a', 'Buget', { favorite: true, categories: ['c1'] }), chart('b', 'Sănătate', { deleted: true })], [category('c1', 'Bugete locale')])
    const before = localStorage.getItem(LEGACY_CHARTS_KEY)
    const db = await openChartsDatabase()

    await expect(migrateFromLocalStorage(db)).resolves.toEqual({ migrated: true, charts: 2, categories: 1 })

    const a = await db.charts.get('a')
    expect(a).toMatchObject({ title: 'Buget', favorite: true, deleted: false, categories: ['c1'] })
    expect(await db.charts.get('b')).toMatchObject({ deleted: true })
    expect(await db.categories.get('c1')).toMatchObject({ name: 'Bugete locale' })
    expect(localStorage.getItem(LEGACY_CHARTS_KEY)).toBe(before)
  })

  it('keeps the first of two charts with one id, the one the list showed', async () => {
    seedLegacy([chart('a', 'Cel nou'), chart('a', 'Cel vechi')])
    const db = await openChartsDatabase()
    await migrateFromLocalStorage(db)
    expect((await db.charts.get('a'))?.title).toBe('Cel nou')
  })

  it('never overwrites a chart the database already holds', async () => {
    seedLegacy([chart('a', 'Din localStorage'), chart('b')])
    const db = await openChartsDatabase()
    await db.charts.add({ ...chart('a', 'Din baza de date'), favorite: false, deleted: false, categories: [] })
    await expect(migrateFromLocalStorage(db)).resolves.toMatchObject({ charts: 1 })
    expect((await db.charts.get('a'))?.title).toBe('Din baza de date')
  })

  it('skips entries that are not charts or categories, and survives a damaged key', async () => {
    seedLegacy([{ id: 'x' }, chart('a'), 'text'], [category('c1', 'Bun'), { id: 'c2' }])
    const db = await openChartsDatabase()
    await expect(migrateFromLocalStorage(db)).resolves.toEqual({ migrated: true, charts: 1, categories: 1 })

    await deleteChartsDatabase()
    seedLegacy('{not json')
    await expect(migrateFromLocalStorage(await openChartsDatabase())).resolves.toEqual({ migrated: true, charts: 0, categories: 0 })
  })

  it('runs once: a category deleted after the copy does not come back', async () => {
    seedLegacy([chart('a')], [category('c1', 'Veche')])
    const db = await openChartsDatabase()
    await migrateFromLocalStorage(db)
    await db.categories.delete('c1')
    await expect(migrateFromLocalStorage(db)).resolves.toEqual({ migrated: false, charts: 0, categories: 0 })
    expect(await db.categories.get('c1')).toBeUndefined()
  })

  it('copies each chart once when two tabs migrate at the same time', async () => {
    seedLegacy([chart('a'), chart('b')], [category('c1', 'Una')])
    const db = await openChartsDatabase()
    const results = await Promise.all([migrateFromLocalStorage(db), migrateFromLocalStorage(db)])
    expect(results.filter((r) => r.migrated)).toHaveLength(1)
    expect(await db.charts.count()).toBe(2)
    expect(await db.categories.count()).toBe(1)
  })

  it('checks the mark without a read-write transaction once the copy is done', async () => {
    const db = await openChartsDatabase()
    await migrateFromLocalStorage(db)
    const transaction = vi.spyOn(db, 'transaction')
    await migrateFromLocalStorage(db)
    expect(transaction).not.toHaveBeenCalled()
  })

  it('marks a browser with nothing saved as migrated too', async () => {
    const db = await openChartsDatabase()
    await expect(migrateFromLocalStorage(db)).resolves.toEqual({ migrated: true, charts: 0, categories: 0 })
    await expect(migrateFromLocalStorage(db)).resolves.toMatchObject({ migrated: false })
  })
})
