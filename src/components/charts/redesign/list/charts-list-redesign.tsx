import { Link } from '@tanstack/react-router'
import { lazy, Suspense } from 'react'
import { BarChart3, Download, MoreHorizontal, Plus, Search, Upload } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { plural } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { ChartCategory, StoredChart } from '@/components/charts/local-store/stored-chart'
import ChartsBackupRestore from '@/components/charts/components/backup-restore/ChartsBackupRestore'
import { ChartCategories } from '@/components/charts/components/chart-categories/ChartCategories'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { keepLanguage } from '@/lib/keep-language'
import { cn } from '@/lib/utils'

export type SortOption = 'newest' | 'oldest' | 'a-z' | 'z-a' | 'favorites-first'
export type ActiveTab = 'all' | 'favorites' | `category:${string}`

/** The items and their chart pictures load only when the browser has charts, as on today's page. */
const ChartItems = lazy(() => import('./chart-list-items'))

interface ChartsListRedesignProps {
  readonly totalCount: number
  readonly favoritesCount: number
  readonly search: string
  readonly onSearchChange: (value: string) => void
  readonly sortBy: SortOption
  readonly onSortChange: (value: SortOption) => void
  readonly activeTab: ActiveTab
  readonly onActiveTabChange: (tab: ActiveTab) => void
  readonly categories: readonly ChartCategory[]
  readonly onCategoriesChange: (next: readonly ChartCategory[]) => void
  /** The charts matching the search, sorted; the tab narrows them here. */
  readonly matching: readonly StoredChart[]
  readonly onDelete: (chartId: string) => void
  readonly onToggleFavorite: (chartId: string) => void
  readonly onToggleCategory: (chartId: string, categoryId: string) => void
  readonly onReload: () => void
  /** False until the saved charts have been read: the empty state waits for it, so it never flashes. */
  readonly loaded: boolean
}

/**
 * The chart list: a quiet head, search and sort, the category tabs, then the charts as a table. It keeps everything
 * the list has always done: search with #categories, sort, tabs and their menus, backup, restore and paste, the star,
 * configure, categories and delete of each chart, and the empty states.
 */
export function ChartsListRedesign(props: ChartsListRedesignProps) {
  const { totalCount, favoritesCount, activeTab, onActiveTabChange, categories, matching, loaded } = props
  const category = activeTab.startsWith('category:') ? categories.find((item) => `category:${item.id}` === activeTab) : undefined
  const shown =
    activeTab === 'favorites' ? matching.filter((chart) => chart.favorite) : category ? matching.filter((chart) => (chart.categories ?? []).includes(category.id)) : matching

  return (
    // The right gutter between `sm` and `xl` is where the site's floating buttons sit.
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 [font-feature-settings:'ss03'] sm:pr-20 md:pl-6 xl:pr-6" data-charts-page="list">
      <Head {...props} />
      {/* Search and sort stay, as they always have, even before the first chart. */}
      <Toolbar {...props} />
      {!loaded ? null : totalCount === 0 ? (
        <NoCharts />
      ) : (
        <>
          <Tabs value={activeTab} onValueChange={(value) => onActiveTabChange(value as ActiveTab)} className="mt-4">
            {/* Today's category tabs and their dialogs, drawn as a quiet underlined row. */}
            <div className="hide-scrollbar max-w-full overflow-x-auto border-b">
              <TabsList
                className={cn(
                  'h-auto min-w-max justify-start gap-5 rounded-none bg-transparent p-0',
                  '[&_[role=tab]]:h-auto [&_[role=tab]]:rounded-none [&_[role=tab]]:border-0 [&_[role=tab]]:border-b-2 [&_[role=tab]]:border-transparent [&_[role=tab]]:bg-transparent [&_[role=tab]]:px-0 [&_[role=tab]]:pb-2.5 [&_[role=tab]]:pt-1 [&_[role=tab]]:text-sm [&_[role=tab]]:font-normal [&_[role=tab]]:text-muted-foreground [&_[role=tab]]:shadow-none',
                  '[&_[role=tab][data-state=active]]:border-foreground [&_[role=tab][data-state=active]]:font-medium [&_[role=tab][data-state=active]]:text-foreground [&_[role=tab][data-state=active]]:shadow-none',
                  '[&>div]:border-0 [&>div]:bg-transparent [&>div]:shadow-none [&_[role=tab]_svg]:hidden',
                )}
              >
                <TabsTrigger value="all">
                  <Trans>All</Trans>
                  <span className="ml-1.5 tabular-nums text-muted-foreground">{totalCount}</span>
                </TabsTrigger>
                <TabsTrigger value="favorites" disabled={favoritesCount === 0}>
                  <Trans>Favorites</Trans>
                  <span className="ml-1.5 tabular-nums text-muted-foreground">{favoritesCount}</span>
                </TabsTrigger>
                <ChartCategories
                  categories={categories}
                  activeTab={activeTab}
                  onChangeActiveTab={(tab) => onActiveTabChange(tab as ActiveTab)}
                  onCategoriesChange={(next) => props.onCategoriesChange(next)}
                  refreshCharts={props.onReload}
                />
              </TabsList>
            </div>
            {/* The active tab's panel: the tabs control it, so a screen reader can follow. */}
            <TabsContent value={activeTab} className="mt-6">
              {shown.length === 0 ? (
                <EmptyTab activeTab={activeTab} categoryName={category?.name} />
              ) : (
                <Suspense fallback={<ItemsLoading />}>
                  <ChartItems
                    charts={shown}
                    categories={categories}
                    onDelete={props.onDelete}
                    onToggleFavorite={props.onToggleFavorite}
                    onToggleCategory={props.onToggleCategory}
                    onOpenCategory={(categoryId) => onActiveTabChange(`category:${categoryId}`)}
                  />
                </Suspense>
              )}
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  )
}

function Head({ totalCount, favoritesCount, onReload }: ChartsListRedesignProps) {
  // Each count is one message, whole, so a language can phrase it its own way.
  const saved = plural(totalCount, { one: '# grafic salvat în acest browser', few: '# grafice salvate în acest browser', other: '# de grafice salvate în acest browser' })
  const favorites = plural(favoritesCount, { one: '# favorit', few: '# favorite', other: '# de favorite' })
  const counts = totalCount === 0 ? t`Graficele tale, salvate în acest browser.` : favoritesCount > 0 ? `${saved}, ${favorites}` : saved
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b pb-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">
          <Trans>Charts</Trans>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{counts}</p>
      </div>
      <div className="flex items-center gap-2">
        {/* Backup, restore and paste: today's component, its two actions in a menu. */}
        <ChartsBackupRestore
          onAfterImport={onReload}
          renderTriggers={({ exportBackup, startImport }) => (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-9 text-muted-foreground hover:text-foreground"
                  aria-label={t`Copie de rezervă`}
                  title={t`Copie de rezervă`}
                >
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={exportBackup}>
                  <Download className="mr-2 size-4" aria-hidden="true" />
                  {t`Descarcă o copie de rezervă`}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={startImport}>
                  <Upload className="mr-2 size-4" aria-hidden="true" />
                  {t`Restaurează dintr-o copie`}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />
        <Button asChild className="gap-2">
          <Link to="/charts/new" search={keepLanguage as never}>
            <Plus className="size-4" aria-hidden="true" />
            <Trans>Create chart</Trans>
          </Link>
        </Button>
      </div>
    </header>
  )
}

function Toolbar({ search, onSearchChange, sortBy, onSortChange }: ChartsListRedesignProps) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <div className="relative min-w-0 flex-1 sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={search} onChange={(event) => onSearchChange(event.currentTarget.value)} placeholder={t`Search charts…`} aria-label={t`Search charts`} className="pl-9" />
      </div>
      <Select value={sortBy} onValueChange={(value) => onSortChange(value as SortOption)}>
        <SelectTrigger className="w-auto min-w-[10rem] gap-2" aria-label={t`Sort by`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value="newest">{t`Newest`}</SelectItem>
          <SelectItem value="oldest">{t`Oldest`}</SelectItem>
          <SelectItem value="a-z">{t`Title A–Z`}</SelectItem>
          <SelectItem value="z-a">{t`Title Z–A`}</SelectItem>
          <SelectItem value="favorites-first">{t`Favorites first`}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}

function NoCharts() {
  return (
    <div className="flex flex-col items-start gap-3 py-14">
      <BarChart3 className="size-8 text-muted-foreground" aria-hidden="true" />
      <h2 className="text-lg font-semibold">
        <Trans>No charts yet</Trans>
      </h2>
      <p className="max-w-prose text-sm text-muted-foreground">
        <Trans>Create your first chart to start visualizing public spending data.</Trans>
      </p>
      <Button asChild className="mt-1 gap-2">
        <Link to="/charts/new" search={keepLanguage as never}>
          <Plus className="size-4" aria-hidden="true" />
          <Trans>Create your first chart</Trans>
        </Link>
      </Button>
    </div>
  )
}

function EmptyTab({ activeTab, categoryName }: { readonly activeTab: ActiveTab; readonly categoryName?: string }) {
  const [title, detail] =
    activeTab === 'favorites'
      ? [t`No favorites yet`, t`Mark charts as favorites to quickly find them here.`]
      : categoryName !== undefined
        ? [t`No charts in “${categoryName}”`, t`Folosește meniul „Categorii” al unui grafic ca să-l adaugi aici.`]
        : [t`No results`, t`Try a different search term or sorting.`]
  return (
    <div className="py-10">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
    </div>
  )
}

function ItemsLoading() {
  return (
    <div className="space-y-3" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <Skeleton key={index} className="h-20 w-full rounded-md" />
      ))}
    </div>
  )
}
