import { Link } from '@tanstack/react-router'
import { ChevronLeft, ExternalLink } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { IconAction, VisibilityMark } from '@/features/maps-hub/components/maps-parts'
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search'

/** The map editor's way out (R13-C1): „‹ Hărți”, the map's visibility and, once it is public, the public map. */
export function MapEditorHeadRow({ visibility, publicId, title }: Readonly<{ visibility: 'private' | 'public'; publicId: string | null; title: string }>) {
  const lang = useMapsLangSearch()
  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b pr-2 pl-1">
      <Button asChild variant="ghost" className="h-11 gap-1 px-2 text-muted-foreground hover:text-foreground md:h-9">
        <Link to="/maps/editor" search={lang} aria-label={t`Back to Maps`}>
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span className="text-sm">{t`Maps`}</span>
        </Link>
      </Button>
      <span className="flex-1" />
      <VisibilityMark visibility={visibility} className="px-1 text-xs text-muted-foreground" />
      {visibility === 'public' && publicId ? (
        <IconAction label={t`Open the public map “${title}”`} tooltip={t`Open the public map`} asChild>
          <Link to="/maps/public/$mapId" params={{ mapId: publicId }} search={lang} target="_blank" rel="noreferrer">
            <ExternalLink className="size-4" aria-hidden="true" />
          </Link>
        </IconAction>
      ) : null}
    </div>
  )
}

/** „Toate seriile tale de date”, under the map's series and in the series dialog; the list then leads back to the map. */
export function MapEditorSeriesLink({ mapId }: Readonly<{ mapId?: string }>) {
  const lang = useMapsLangSearch()
  return (
    <Link
      to="/maps/datasets"
      search={mapId ? { from: mapId, ...lang } : lang}
      className="inline-flex min-h-11 w-fit items-center rounded-sm text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-8 md:text-xs"
    >
      {t`All your data series`}
    </Link>
  )
}
