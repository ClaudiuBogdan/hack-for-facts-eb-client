import { Link } from '@tanstack/react-router'
import { Copy, ExternalLink, Globe, History, Lock, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { AdvancedMapAnalyticsMapSummary } from '@/features/advanced-map-analytics/api/schemas'
import { useMapsLangSearch } from '../navigation/maps-search'
import { formatCount } from '../utils/maps-format'
import { Actions, Cell, PhoneMeta, ROW_LINK, Row } from './maps-table'
import { IconAction, MENU_TOUCH, VisibilityMark, When } from './maps-parts'

/** A map as the list shows it: `title` is the name a reader sees („Hartă fără titlu” for a map nobody named). */
export interface MapItem extends AdvancedMapAnalyticsMapSummary {
  readonly untitled: boolean
  /** „nicio versiune”, „1 versiune”, „24 de versiuni”. */
  readonly versions: string
}

/** Name · Vizibilitate · Versiuni · Modificată · actions. */
export const MAP_COLUMNS = 'md:grid-cols-[minmax(0,1fr)_7.5rem_5rem_8rem_5.5rem]'

export function MapRow({
  map,
  onRename,
  onVisibility,
  onCopy,
  onVersions,
  onDelete,
}: Readonly<{
  map: MapItem
  onRename: (map: MapItem) => void
  onVisibility: (map: MapItem) => void
  onCopy: (map: MapItem) => void
  onVersions: (map: MapItem) => void
  onDelete: (map: MapItem) => void
}>) {
  const lang = useMapsLangSearch()
  const { locale } = useLingui().i18n
  const title = map.title
  const versions = map.versions
  // The public page of a published map, in a new tab.
  const publicId = map.state === 'public' ? map.publicId : null
  return (
    <Row columns={MAP_COLUMNS}>
      <div className="min-w-0">
        <Link to="/maps/editor/$mapId" params={{ mapId: map.id }} search={lang} preload="intent" className={ROW_LINK}>
          {title}
        </Link>
        <PhoneMeta items={[<VisibilityMark key="v" visibility={map.state} />, versions, <When key="w" iso={map.updatedAt} />]} />
      </div>
      <Cell>
        <VisibilityMark visibility={map.state} />
      </Cell>
      <Cell className="text-muted-foreground tabular-nums">
        <span title={versions}>{map.snapshotCount === 0 ? '–' : formatCount({ value: map.snapshotCount, locale })}</span>
      </Cell>
      <Cell className="text-muted-foreground">
        <When iso={map.updatedAt} />
      </Cell>
      <Actions>
        {publicId !== null ? (
          <IconAction
            label={t`Open the public map “${title}”`}
            tooltip={t`Open the public map`}
            className="hidden md:inline-flex md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
            asChild
          >
            <Link to="/maps/public/$mapId" params={{ mapId: publicId }} search={lang} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" aria-hidden="true" />
            </Link>
          </IconAction>
        ) : (
          <span className="hidden size-9 md:block" aria-hidden="true" />
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconAction label={t`Actions for “${title}”`} tooltip={t`More actions`}>
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </IconAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn('w-64', MENU_TOUCH)}>
            {publicId !== null ? (
              <DropdownMenuItem asChild>
                <Link to="/maps/public/$mapId" params={{ mapId: publicId }} search={lang} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {t`Open the public map`}
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => onRename(map)}>
              <Pencil className="size-4" aria-hidden="true" />
              {t`Rename`}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onVisibility(map)}>
              {map.state === 'public' ? <Lock className="size-4" aria-hidden="true" /> : <Globe className="size-4" aria-hidden="true" />}
              {map.state === 'public' ? t`Make it private` : t`Publish the map`}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onCopy(map)}>
              <Copy className="size-4" aria-hidden="true" />
              {t`Make a copy`}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onVersions(map)} disabled={map.snapshotCount < 2}>
              <History className="size-4" aria-hidden="true" />
              {t`Copy from another version…`}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onDelete(map)}>
              <Trash2 className="size-4" aria-hidden="true" />
              {t`Delete`}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Actions>
    </Row>
  )
}
