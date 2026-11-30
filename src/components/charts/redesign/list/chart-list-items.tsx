import { Link } from '@tanstack/react-router'
import { ExternalLink, Pencil, Star, Tags } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import type { ChartCategory, StoredChart } from '@/components/charts/chartsStore'
import { ChartPreview } from '@/components/charts/components/chart-preview/ChartPreview'
import { ChartStyleContext } from '@/components/charts/components/chart-renderer/chart-style'
import { Button } from '@/components/ui/button'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'
import { Analytics } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { DeleteMenuItem, RowMenu } from '../row-parts'
import { chartTypeLabel, relativeTime, seriesCountLabel } from './list-format'

export interface ChartItemsProps {
  /** A: a gallery of pictures. B: a table, one row per chart. */
  readonly layout: 'a' | 'b'
  readonly charts: readonly StoredChart[]
  readonly categories: readonly ChartCategory[]
  readonly onDelete: (chartId: string) => void
  readonly onToggleFavorite: (chartId: string) => void
  readonly onToggleCategory: (chartId: string, categoryId: string) => void
  readonly onOpenCategory: (categoryId: string) => void
}

type ItemProps = Omit<ChartItemsProps, 'layout' | 'charts'> & { readonly chart: StoredChart }

/** The saved charts as a gallery (A) or a table (B). Loaded only when the browser has charts. */
export default function ChartItems({ layout, charts, ...rest }: ChartItemsProps) {
  if (layout === 'a') {
    return (
      <ul className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
        {charts.map((chart) => (
          <GalleryItem key={chart.id} chart={chart} {...rest} />
        ))}
      </ul>
    )
  }
  return (
    <div>
      <div className="hidden grid-cols-[10rem_minmax(0,1fr)_11rem_9.5rem_5rem] gap-x-5 border-b pb-2 text-xs text-muted-foreground md:grid">
        <span>{t`Grafic`}</span>
        <span />
        <span>{t`Tip`}</span>
        <span>{t`Modificat`}</span>
        <span />
      </div>
      <ul>
        {charts.map((chart) => (
          <TableRow key={chart.id} chart={chart} {...rest} />
        ))}
      </ul>
    </div>
  )
}

const openSearch = (chart: StoredChart, view: 'overview' | 'config') => ({ view, chart })

/** The chart's lines, bars or shapes, without title, axes or legend: the title is under the picture. */
function Thumbnail({ chart, height }: { readonly chart: StoredChart; readonly height: number }) {
  return (
    <ChartStyleContext.Provider value="thumbnail">
      <ChartPreview
        chart={chart}
        height={height}
        className="h-full [&_.recharts-legend-wrapper]:hidden [&_h2]:hidden [&_svg_text]:hidden"
        customizeChart={(draft) => {
          draft.config.showLegend = false
          draft.config.showTooltip = false
        }}
      />
    </ChartStyleContext.Provider>
  )
}

function OpenLink({
  chart,
  source,
  className,
  children,
  label,
}: {
  readonly chart: StoredChart
  readonly source: string
  readonly className?: string
  readonly children: React.ReactNode
  readonly label?: string
}) {
  return (
    <Link
      to="/charts/$chartId"
      params={{ chartId: chart.id }}
      search={openSearch(chart, 'overview')}
      className={className}
      aria-label={label}
      onClick={() => Analytics.capture(Analytics.EVENTS.ChartOpened, { chart_id: chart.id, source })}
    >
      {children}
    </Link>
  )
}

function useMeta(chart: StoredChart) {
  const { i18n } = useLingui()
  const count = Array.isArray(chart.series) ? chart.series.length : 0
  return {
    title: chart.title?.trim() || t`Untitled Chart`,
    kind: `${chartTypeLabel(chart.config.chartType)}, ${seriesCountLabel(count)}`,
    when: relativeTime(chart.updatedAt, i18n.locale),
  }
}

function CategoryChips({ chart, categories, onOpenCategory }: Pick<ItemProps, 'chart' | 'categories' | 'onOpenCategory'>) {
  const own = categories.filter((category) => (chart.categories ?? []).includes(category.id))
  if (own.length === 0) return null
  return (
    <span className="flex flex-wrap gap-x-2 gap-y-0.5">
      {own.map((category) => (
        <button
          key={category.id}
          type="button"
          onClick={() => onOpenCategory(category.id)}
          className="rounded-sm text-xs text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          #{category.name}
        </button>
      ))}
    </span>
  )
}

function FavoriteButton({ chart, onToggleFavorite, title }: Pick<ItemProps, 'chart' | 'onToggleFavorite'> & { readonly title: string }) {
  const label = chart.favorite ? t`Scoate „${title}” de la favorite` : t`Adaugă „${title}” la favorite`
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-pressed={!!chart.favorite}
      aria-label={label}
      title={label}
      onClick={() => onToggleFavorite(chart.id)}
      className={cn('size-8 shrink-0', chart.favorite ? 'text-amber-500 hover:text-amber-600' : 'text-muted-foreground hover:text-foreground')}
    >
      <Star className={cn('size-4', chart.favorite && 'fill-current')} aria-hidden="true" />
    </Button>
  )
}

function ItemMenu({
  chart,
  categories,
  onDelete,
  onToggleCategory,
  title,
}: Pick<ItemProps, 'chart' | 'categories' | 'onDelete' | 'onToggleCategory'> & { readonly title: string }) {
  return (
    <RowMenu label={t`Acțiuni pentru „${title}”`}>
      <DropdownMenuItem asChild>
        {/* The router's own link, so the menu item's role, focus and selection reach the element. */}
        <Link
          to="/charts/$chartId"
          params={{ chartId: chart.id }}
          search={openSearch(chart, 'overview')}
          onClick={() => Analytics.capture(Analytics.EVENTS.ChartOpened, { chart_id: chart.id, source: 'card_menu' })}
        >
          <ExternalLink className="mr-2 size-4" aria-hidden="true" />
          {t`Deschide`}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link
          to="/charts/$chartId"
          params={{ chartId: chart.id }}
          search={openSearch(chart, 'config')}
          onClick={() => Analytics.capture(Analytics.EVENTS.ChartViewChanged, { chart_id: chart.id, view: 'config', source: 'card_menu' })}
        >
          <Pencil className="mr-2 size-4" aria-hidden="true" />
          <Trans>Configure</Trans>
        </Link>
      </DropdownMenuItem>
      {categories.length > 0 ? (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Tags className="mr-2 size-4" aria-hidden="true" />
            {t`Categorii`}
          </DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent>
              {categories.map((category) => (
                <DropdownMenuCheckboxItem
                  key={category.id}
                  checked={(chart.categories ?? []).includes(category.id)}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={() => {
                    Analytics.capture(Analytics.EVENTS.ChartCategoryToggled, { chart_id: chart.id, category_id: category.id })
                    onToggleCategory(chart.id, category.id)
                  }}
                >
                  {category.name}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>
      ) : null}
      <DropdownMenuSeparator />
      <DeleteMenuItem onDelete={() => onDelete(chart.id)} />
    </RowMenu>
  )
}

/** A: the picture first, then the title and what it is; the star and the menu beside the title. */
function GalleryItem(props: ItemProps) {
  const { chart } = props
  const { title, kind, when } = useMeta(chart)
  return (
    <li className="flex min-w-0 flex-col">
      <OpenLink
        chart={chart}
        source="card_preview"
        label={title}
        className="block aspect-[16/10] overflow-hidden rounded-lg border bg-background p-2 transition-colors hover:border-foreground/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Thumbnail chart={chart} height={220} />
      </OpenLink>
      <div className="mt-3 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-medium leading-snug">
            <OpenLink
              chart={chart}
              source="card_title"
              className="line-clamp-2 rounded-sm hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              {title}
            </OpenLink>
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {kind}
            <span aria-hidden="true">, </span>
            {when}
          </p>
          <div className="mt-1">
            <CategoryChips {...props} />
          </div>
        </div>
        <FavoriteButton {...props} title={title} />
        <ItemMenu {...props} title={title} />
      </div>
    </li>
  )
}

/** B: one row per chart, a small picture, then the title, what it is and when it changed. */
function TableRow(props: ItemProps) {
  const { chart } = props
  const { title, kind, when } = useMeta(chart)
  return (
    <li className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b py-3 md:grid-cols-[10rem_minmax(0,1fr)_11rem_9.5rem_5rem] md:gap-x-5">
      <OpenLink
        chart={chart}
        source="card_preview"
        label={title}
        className="block h-20 overflow-hidden rounded-md border bg-background p-1 transition-colors hover:border-foreground/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Thumbnail chart={chart} height={70} />
      </OpenLink>
      <div className="min-w-0">
        <h2 className="text-sm font-medium leading-snug">
          <OpenLink chart={chart} source="card_title" className="line-clamp-2 rounded-sm hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
            {title}
          </OpenLink>
        </h2>
        {chart.description ? <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{chart.description}</p> : null}
        <p className="mt-0.5 text-xs text-muted-foreground md:hidden">
          {kind}
          <span aria-hidden="true">, </span>
          {when}
        </p>
        <div className="mt-1">
          <CategoryChips {...props} />
        </div>
      </div>
      <span className="hidden text-sm text-muted-foreground md:block">{kind}</span>
      <span className="hidden text-sm tabular-nums text-muted-foreground md:block">{when}</span>
      <div className="flex items-center justify-end gap-0.5">
        <FavoriteButton {...props} title={title} />
        <ItemMenu {...props} title={title} />
      </div>
    </li>
  )
}
