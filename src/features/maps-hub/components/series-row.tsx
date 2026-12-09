import { Link } from '@tanstack/react-router'
import { Copy, Eye, Globe, MapPlus, MoreHorizontal, Trash2 } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { AdvancedMapDatasetSummary } from '@/features/advanced-map-datasets/api/schemas'
import { usePrivateLocked } from '../data/private-lock'
import { useMapsLangSearch } from '../navigation/maps-search'
import { formatCount } from '../utils/maps-format'
import { Actions, Cell, PhoneMeta, ROW_LINK, Row } from './maps-table'
import { IconAction, MENU_TOUCH, VisibilityMark, When, type Visibility } from './maps-parts'

/** Name · Vizibilitate (or Unitate for public series) · Valori · Modificată · actions. */
export const SERIES_COLUMNS = 'md:grid-cols-[minmax(0,1fr)_7.5rem_5rem_8rem_5.5rem]'

const VISIBILITIES: readonly Visibility[] = ['private', 'unlisted', 'public']

export interface SeriesRowActions {
  readonly onUseInMap: (series: AdvancedMapDatasetSummary) => void
  readonly onCopy: (series: AdvancedMapDatasetSummary) => void
  /** Own series only. */
  readonly onVisibility: (series: AdvancedMapDatasetSummary, visibility: Visibility) => void
  /** Own series only. */
  readonly onDelete: (series: AdvancedMapDatasetSummary) => void
}

/**
 * A series in the list. Own series open their page; public ones (`mine` false, always with a public id) their public
 * page. „Valori” is a number; the sentence („214 din 3.186 de UAT-uri au o valoare” once the UAT list is known) is its
 * tooltip and the phone's line.
 */
export function SeriesRow({
  series,
  mine,
  uatTotal,
  actions,
}: Readonly<{ series: AdvancedMapDatasetSummary; mine: boolean; uatTotal: number | null; actions: SeriesRowActions }>) {
  const lang = useMapsLangSearch()
  const { locale } = useLingui().i18n
  const title = series.title
  const count = series.rowCount
  const valueCount = formatCount({ value: count, locale })
  const uatCount = uatTotal === null ? '' : formatCount({ value: uatTotal, locale })
  const values = uatTotal === null ? plural(count, { one: '# value', other: '# values' }) : t`${valueCount} of ${uatCount} UATs have a value`
  const publicId = series.publicId ?? ''
  const link = mine ? (
    <Link to="/maps/datasets/$datasetId" params={{ datasetId: series.id }} search={lang} preload="intent" className={ROW_LINK}>
      {title}
    </Link>
  ) : (
    <Link to="/maps/datasets/public/$publicId" params={{ publicId }} search={lang} className={ROW_LINK}>
      {title}
    </Link>
  )
  const second = mine ? <VisibilityMark visibility={series.visibility} /> : series.unit
  return (
    <Row columns={SERIES_COLUMNS}>
      <div className="min-w-0">
        {link}
        <PhoneMeta items={[...(second ? [second] : []), values, <When key="w" iso={series.updatedAt} />]} />
      </div>
      <Cell className={mine ? undefined : 'text-muted-foreground'}>{second}</Cell>
      <Cell className="text-muted-foreground tabular-nums">
        <span title={values}>{valueCount}</span>
      </Cell>
      <Cell className="text-muted-foreground">
        <When iso={series.updatedAt} />
      </Cell>
      <Actions>
        <IconAction
          label={t`Use “${title}” in a new map`}
          tooltip={t`Use in a new map`}
          className="hidden md:inline-flex md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
          onClick={() => actions.onUseInMap(series)}
        >
          <MapPlus className="size-4" aria-hidden="true" />
        </IconAction>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconAction label={t`Actions for “${title}”`} tooltip={t`More actions`}>
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </IconAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn('w-64', MENU_TOUCH)}>
            <DropdownMenuItem onSelect={() => actions.onUseInMap(series)}>
              <MapPlus className="size-4" aria-hidden="true" />
              {t`Use in a new map`}
            </DropdownMenuItem>
            {mine ? null : (
              <DropdownMenuItem asChild>
                <Link to="/maps/datasets/public/$publicId" params={{ publicId }} search={lang}>
                  <Eye className="size-4" aria-hidden="true" />
                  {t`See the values`}
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => actions.onCopy(series)}>
              <Copy className="size-4" aria-hidden="true" />
              {mine ? t`Make a copy` : t`Make your own copy`}
            </DropdownMenuItem>
            {mine ? <OwnSeriesItems series={series} actions={actions} /> : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </Actions>
    </Row>
  )
}

function visibilityName(visibility: Visibility): string {
  switch (visibility) {
    case 'private':
      return t`Private`
    case 'unlisted':
      return t`Unlisted`
    case 'public':
      return t`Public`
  }
}

/** Who sees the series. „Privată” is off while a public map uses it (the server refused it once in this visit). */
function VisibilityChoices({ series, actions }: Readonly<{ series: AdvancedMapDatasetSummary; actions: SeriesRowActions }>) {
  const locked = usePrivateLocked(series.id)
  return (
    <>
      <DropdownMenuRadioGroup value={series.visibility} onValueChange={(value) => actions.onVisibility(series, value as Visibility)}>
        {VISIBILITIES.map((visibility) => (
          <DropdownMenuRadioItem key={visibility} value={visibility} disabled={visibility === 'private' && locked}>
            {visibilityName(visibility)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      {locked ? <DropdownMenuLabel className="max-w-56 text-xs font-normal text-muted-foreground">{t`A public map uses it, so it can't be private.`}</DropdownMenuLabel> : null}
    </>
  )
}

function OwnSeriesItems({ series, actions }: Readonly<{ series: AdvancedMapDatasetSummary; actions: SeriesRowActions }>) {
  return (
    <>
      {/* A submenu opens sideways, off a 360 px screen: on a phone the three choices sit in the menu itself. */}
      <div className="hidden md:block">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Globe className="size-4" aria-hidden="true" />
            {t`Visibility`}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <VisibilityChoices series={series} actions={actions} />
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </div>
      <div className="md:hidden">
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t`Who sees it`}</DropdownMenuLabel>
        <VisibilityChoices series={series} actions={actions} />
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => actions.onDelete(series)}>
        <Trash2 className="size-4" aria-hidden="true" />
        {t`Delete`}
      </DropdownMenuItem>
    </>
  )
}
