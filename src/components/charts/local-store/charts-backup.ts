import { z } from 'zod'
import { chartCategorySchema, storedChartSchema, type ChartCategory, type StoredChart } from './stored-chart'

/** The file "Backup" writes and "Restore" (or a paste) reads back. */
const chartsBackupSchema = z
  .object({
    type: z.literal('charts-backup').default('charts-backup'),
    version: z.literal(1).default(1),
    exportedAt: z.string().optional(),
    charts: z.array(storedChartSchema).default([]),
    categories: z.array(chartCategorySchema).default([]),
  })
  .passthrough()
export type ChartsBackupFile = z.infer<typeof chartsBackupSchema>

export type ImportConflict = { readonly id: string; readonly currentTitle: string; readonly importedTitle: string }
export type ImportPreview = {
  readonly totalCharts: number
  readonly unique: number
  readonly conflicts: readonly ImportConflict[]
  readonly totalCategories: number
  readonly categoriesNew: number
  readonly categoriesMatchedByName: number
}
/** What to do with an imported chart whose id this browser already has. */
export type ConflictStrategy = 'skip' | 'replace' | 'keep-both'
export type ImportResult = { readonly added: number; readonly replaced: number; readonly duplicated: number; readonly skipped: number }

/** What this browser holds, as the import compares against it. */
export type SavedChartsSnapshot = { readonly charts: readonly StoredChart[]; readonly categories: readonly ChartCategory[] }

export type ParsedBackup = { readonly ok: true; readonly backup: ChartsBackupFile } | { readonly ok: false; readonly error: string }

export function parseBackup(input: unknown): ParsedBackup {
  const parsed = chartsBackupSchema.safeParse(input)
  if (parsed.success) return { ok: true, backup: parsed.data }
  return { ok: false, error: parsed.error.issues.map((issue) => issue.message).join('\n') }
}

export function createBackupFile(saved: SavedChartsSnapshot, now = new Date().toISOString()): ChartsBackupFile {
  return { type: 'charts-backup', version: 1, exportedAt: now, charts: [...saved.charts], categories: [...saved.categories] }
}

const byName = (categories: readonly ChartCategory[]) => new Map(categories.map((category) => [category.name.toLowerCase(), category]))

export function previewBackupImport(backup: ChartsBackupFile, current: SavedChartsSnapshot): ImportPreview {
  const currentById = new Map(current.charts.map((chart) => [chart.id, chart]))
  const conflicts = backup.charts.flatMap((imported) => {
    const existing = currentById.get(imported.id)
    return existing ? [{ id: imported.id, currentTitle: existing.title, importedTitle: imported.title }] : []
  })
  const currentByName = byName(current.categories)
  const categoriesMatchedByName = backup.categories.filter((category) => currentByName.has(category.name.toLowerCase())).length
  return {
    totalCharts: backup.charts.length,
    unique: backup.charts.length - conflicts.length,
    conflicts,
    totalCategories: backup.categories.length,
    categoriesNew: backup.categories.length - categoriesMatchedByName,
    categoriesMatchedByName,
  }
}

export type ImportPlan = {
  /** The charts to write (new ones, replacements, copies); the rest stay as they are. */
  readonly charts: readonly StoredChart[]
  /** The categories to add; an imported category that matches one here by id or name is filed under that one. */
  readonly categories: readonly ChartCategory[]
  readonly result: ImportResult
}

/** What importing `backup` writes, decided without touching storage, so the store can apply it in one transaction. */
export function planBackupImport({
  backup,
  current,
  strategy,
  now = new Date().toISOString(),
  newId = () => crypto.randomUUID(),
}: {
  readonly backup: ChartsBackupFile
  readonly current: SavedChartsSnapshot
  readonly strategy: ConflictStrategy
  readonly now?: string
  readonly newId?: () => string
}): ImportPlan {
  const currentCategoriesById = new Map(current.categories.map((category) => [category.id, category]))
  const currentCategoriesByName = byName(current.categories)
  const categoryIdOf = new Map<string, string>()
  const categories: ChartCategory[] = []
  for (const imported of backup.categories) {
    if (categoryIdOf.has(imported.id)) continue // a file can repeat an id (by hand): the first one counts
    const existing = currentCategoriesById.get(imported.id) ?? currentCategoriesByName.get(imported.name.toLowerCase())
    categoryIdOf.set(imported.id, existing?.id ?? imported.id)
    if (!existing) categories.push(imported)
  }

  const currentById = new Map(current.charts.map((chart) => [chart.id, chart]))
  const result = { added: 0, replaced: 0, duplicated: 0, skipped: 0 }
  const charts: StoredChart[] = []
  for (const original of backup.charts) {
    const imported = { ...original, categories: [...new Set(original.categories.map((id) => categoryIdOf.get(id) ?? id))] }
    const existing = currentById.get(imported.id)
    if (!existing) {
      charts.push(imported)
      result.added += 1
    } else if (strategy === 'replace') {
      charts.push({ ...imported, favorite: existing.favorite, deleted: existing.deleted, updatedAt: now })
      result.replaced += 1
    } else if (strategy === 'keep-both') {
      charts.push({ ...imported, id: newId(), title: imported.title ? `${imported.title} (Imported)` : 'Imported Chart', createdAt: now, updatedAt: now })
      result.duplicated += 1
    } else {
      result.skipped += 1
    }
  }
  return { charts, categories, result }
}
