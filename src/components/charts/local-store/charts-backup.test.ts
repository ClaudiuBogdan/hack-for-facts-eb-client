import { describe, expect, it, vi } from 'vitest'
import { createDefaultChart } from '@/schemas/constants'
import { parseBackup, planBackupImport, previewBackupImport, type ChartsBackupFile } from './charts-backup'
import type { ChartCategory, StoredChart } from './stored-chart'

vi.mock('@/lib/logger', () => ({ createLogger: () => ({ warn: vi.fn(), error: vi.fn() }) }))

const NOW = '2026-12-10T12:00:00.000Z'
const stored = (id: string, extra: Partial<StoredChart> = {}): StoredChart =>
  ({ ...createDefaultChart(), id, title: `Grafic ${id}`, favorite: false, deleted: false, categories: [], ...extra }) as StoredChart
const category = (id: string, name: string): ChartCategory => ({ id, name, createdAt: NOW, updatedAt: NOW })
const backupOf = (charts: StoredChart[], categories: ChartCategory[] = []): ChartsBackupFile => ({ type: 'charts-backup', version: 1, charts, categories })
const none = { charts: [] as StoredChart[], categories: [] as ChartCategory[] }

describe('parseBackup', () => {
  it('reads a backup file and refuses what is not one', () => {
    expect(parseBackup(backupOf([stored('a')]))).toMatchObject({ ok: true, backup: { charts: [{ id: 'a' }] } })
    expect(parseBackup({ charts: 'not-an-array' })).toMatchObject({ ok: false })
  })
})

describe('previewBackupImport', () => {
  it('counts the new charts and names the ones this browser already has', () => {
    const preview = previewBackupImport(backupOf([stored('a', { title: 'Importat' }), stored('b')], [category('c1', 'Educație')]), {
      charts: [stored('a', { title: 'Existent' })],
      categories: [category('x', 'educație')],
    })
    expect(preview).toEqual({
      totalCharts: 2,
      unique: 1,
      conflicts: [{ id: 'a', currentTitle: 'Existent', importedTitle: 'Importat' }],
      totalCategories: 1,
      categoriesNew: 0,
      categoriesMatchedByName: 1,
    })
  })
})

describe('planBackupImport', () => {
  const plan = (backup: ChartsBackupFile, current = none, strategy: 'skip' | 'replace' | 'keep-both' = 'skip') =>
    planBackupImport({ backup, current, strategy, now: NOW, newId: () => 'fresh-id' })

  it('adds the charts this browser lacks', () => {
    const { charts, result } = plan(backupOf([stored('a')]))
    expect(charts.map((c) => c.id)).toEqual(['a'])
    expect(result).toEqual({ added: 1, replaced: 0, duplicated: 0, skipped: 0 })
  })

  it('skips a chart this browser has, with "skip"', () => {
    const { charts, result } = plan(backupOf([stored('a', { title: 'Importat' })]), { charts: [stored('a')], categories: [] })
    expect(charts).toEqual([])
    expect(result.skipped).toBe(1)
  })

  it('replaces it with "replace", keeping its star and deleted mark', () => {
    const current = { charts: [stored('a', { favorite: true, deleted: true })], categories: [] }
    const { charts, result } = plan(backupOf([stored('a', { title: 'Importat' })]), current, 'replace')
    expect(charts).toEqual([expect.objectContaining({ id: 'a', title: 'Importat', favorite: true, deleted: true, updatedAt: NOW })])
    expect(result.replaced).toBe(1)
  })

  it('adds a copy under a new id with "keep-both"', () => {
    const { charts, result } = plan(backupOf([stored('a', { title: 'Importat' })]), { charts: [stored('a')], categories: [] }, 'keep-both')
    expect(charts).toEqual([expect.objectContaining({ id: 'fresh-id', title: 'Importat (Imported)', createdAt: NOW, updatedAt: NOW })])
    expect(result.duplicated).toBe(1)
  })

  it('adds a category repeated under one id in the file once', () => {
    const { categories } = plan(backupOf([], [category('dup', 'Prima'), category('dup', 'A doua')]))
    expect(categories.map((c) => c.name)).toEqual(['Prima'])
  })

  it('adds new categories and files charts under an existing category of the same name', () => {
    const backup = backupOf([stored('a', { categories: ['imported-same', 'imported-new'] })], [category('imported-same', 'Bugete'), category('imported-new', 'Nouă')])
    const { charts, categories } = plan(backup, { charts: [], categories: [category('mine', 'bugete')] })
    expect(categories.map((c) => c.id)).toEqual(['imported-new'])
    expect(charts[0]?.categories).toEqual(['mine', 'imported-new'])
  })
})
