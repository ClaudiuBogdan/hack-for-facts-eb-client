import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ComponentProps, ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

type Search = Record<string, unknown> | ((previous: Record<string, unknown>) => Record<string, unknown>) | undefined
// A link's search as the router would build it, from an English page with keys of its own.
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ to, search, children }: { readonly to: string; readonly search: Search; readonly children: ReactNode }) => (
    <a href={to} data-search={JSON.stringify(typeof search === 'function' ? search({ lang: 'en', q: 'x' }) : search ?? {})}>{children}</a>
  ),
}))
vi.mock('@/components/charts/components/backup-restore/ChartsBackupRestore', () => ({ default: () => null }))

const { ChartsListRedesign } = await import('./redesign/list/charts-list-redesign')
const { default: ChartItems } = await import('./redesign/list/chart-list-items')
const none = vi.fn()

describe('the links between the chart pages', () => {
  it('open a new chart in the language of the list', () => {
    const props = { totalCount: 0, favoritesCount: 0, search: '', onSearchChange: none, sortBy: 'newest', onSortChange: none, activeTab: 'all', onActiveTabChange: none, categories: [], onCategoriesChange: none, matching: [], onDelete: none, onToggleFavorite: none, onToggleCategory: none, onReload: none, loaded: true }
    render(<ChartsListRedesign {...(props as unknown as ComponentProps<typeof ChartsListRedesign>)} />)
    const links = screen.getAllByRole('link')
    expect(links.map((link) => [link.getAttribute('href'), link.dataset.search])).toEqual([['/charts/new', '{"lang":"en"}'], ['/charts/new', '{"lang":"en"}']])
  })

  it('open a saved chart in the language of the list, and nothing else of its address', () => {
    const chart = { id: 'c1', title: 'Buget', config: { chartType: 'line' }, series: [], annotations: [], createdAt: '2026-12-29T00:00:00Z', updatedAt: '2026-12-29T00:00:00Z' }
    const props = { charts: [chart], categories: [], onDelete: none, onToggleFavorite: none, onToggleCategory: none, onOpenCategory: none }
    render(<ChartItems {...(props as unknown as ComponentProps<typeof ChartItems>)} />)
    const searches = screen.getAllByRole('link').map((link) => link.dataset.search)
    expect(new Set(searches)).toEqual(new Set([JSON.stringify({ view: 'overview', chart, lang: 'en' })]))
  })

  // The language is in the address: a link without it loads the Romanian page anew, and a chart begun there is not kept.
  it('all take the language along', () => {
    const forgetful = ['src/components/charts', 'src/routes/charts'].flatMap((folder) =>
      readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file)).flatMap((file) =>
        [...readFileSync(join(folder, file), 'utf8').matchAll(/<Link\s[^>]*?to="\/charts[^>]*?(?:=>[^>]*?)*>|navigate\(\{\s*to: "\/charts[^\n]*/g)]
          .map((match) => match[0]).filter((link) => !/keepLanguage|openSearch\(|\.\.\.prev/.test(link)).map((link) => `${file}: ${link.replace(/\s+/g, ' ').slice(0, 90)}`),
      ),
    )
    expect(forgetful).toEqual([])
  })
})
